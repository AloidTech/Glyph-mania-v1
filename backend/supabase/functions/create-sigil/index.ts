import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.33.1";
import { decode } from "https://deno.land/std@0.177.0/encoding/base64.ts";

// Interfaces to match our expected payload
interface CreateSigilRequest {
  id?: string;
  previous_id?: string;
  label: string;
  description: string;
  tier: number;
  cover_asset?: string;
  texture_key: string;
  type?: 'effector' | 'augmentor';
  element?: string | null;
  augmentor_type?: 'position' | 'form' | null;
  position_type?: 'projection' | 'station' | null;
  form_type?: string | null;
  coverImageBase64?: string;
  sigil_type?: 'effector' | 'form' | 'position';
  element_id?: string | null;
  base_hit_damage?: number | null;
  shape_type?: 'SPHERE' | 'RING_VORTEX' | 'LANCE_RAY' | 'WALL' | null;
  radius_tiles?: number | null;
  penetration_count?: number | null;
  hit_damage_multiplier?: number | null;
  tick_damage_multiplier?: number | null;
  interval_multiplier?: number | null;
  duration_multiplier?: number | null;
  initial_speed_multiplier?: number | null;
  acceleration_multiplier?: number | null;
  max_speed_multiplier?: number | null;
  base_lifetime_seconds?: number | null;
}

const DEFAULT_ADMIN_EMAILS = ['zanealoid@gmail.com', 'aloidtech@gmail.com'];

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // 1. Authenticate the User
    const authHeader = req.headers.get('Authorization')!;
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);

    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });
    }

    // 1.1 Validate if the user has an Admin role
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const jwtClaims = decodeJwtPayload(token);
    const envAdminEmails = (Deno.env.get('ADMIN_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const userEmail = (user.email ?? '').trim().toLowerCase();

    const isAdmin =
      profile?.role === 'admin' ||
      jwtClaims?.user_role === 'admin' ||
      jwtClaims?.role === 'admin' ||
      user.app_metadata?.role === 'admin' ||
      user.app_metadata?.user_role === 'admin' ||
      user.user_metadata?.role === 'admin' ||
      (userEmail !== '' && (envAdminEmails.includes(userEmail) || DEFAULT_ADMIN_EMAILS.includes(userEmail)));

    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Only admins can create or modify sigils." }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. Parse Request
    const payload = await req.json() as CreateSigilRequest;

    // 3. Validation Logic
    if (!payload.label) {
      throw new Error("Label is required.");
    }

    let derivedSigilType = payload.sigil_type;
    let derivedType = payload.type;

    if (!derivedSigilType) {
      if (!derivedType) {
        throw new Error("Either sigil_type or type is required.");
      }

      if (derivedType === 'effector') {
        if (!payload.element) throw new Error("Effectors must have an element.");
        derivedSigilType = 'effector';
      } else if (derivedType === 'augmentor') {
        if (!payload.augmentor_type) throw new Error("Augmentors must specify an augmentor_type (position or form).");
        derivedSigilType = payload.augmentor_type;
      }
    } else if (!derivedType) {
      derivedType = derivedSigilType === 'effector' ? 'effector' : 'augmentor';
    }

    // Normalize discriminated fields to satisfy Postgres CHECK constraints
    const normalizedElement = derivedSigilType === 'effector' ? (payload.element || 'fire') : null;
    const normalizedElementId = derivedSigilType === 'effector'
      ? (payload.element_id || (normalizedElement ? normalizedElement.toUpperCase() : null))
      : null;
    const normalizedAugmentorType = derivedSigilType === 'effector' ? null : derivedSigilType;
    const normalizedPositionType =
      derivedSigilType === 'position'
        ? (payload.position_type || (`${payload.id ?? ''} ${payload.label ?? ''}`.toLowerCase().includes('station') ? 'station' : 'projection'))
        : null;
    const normalizedFormType = derivedSigilType === 'form' ? (payload.form_type || 'dash') : null;

    // 4. Insert, Upsert, or Rename in Database
    const cleanLabel = (payload.label || 'sigil').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const prefix = derivedType === 'effector' ? 'eff' : derivedType === 'augmentor' ? 'aug' : 'sigil';
    const fallbackId = `${prefix}-${cleanLabel}-${Date.now().toString(36).slice(-4)}`;
    const sigilId = (payload.id || fallbackId).trim();
    const previousId = payload.previous_id?.trim();

    if (!sigilId) {
      throw new Error("Sigil ID cannot be empty.");
    }

    let coverAsset = payload.cover_asset || '/sigils/covers/eff-fire.png';
    if (payload.coverImageBase64) {
      try {
        const base64Data = payload.coverImageBase64.replace(/^data:image\/\w+;base64,/, "");
        const imageBytes = decode(base64Data);

        const filePath = `sigils/${sigilId}.png`;

        const { error: uploadError } = await supabaseClient.storage
          .from('assets')
          .upload(filePath, imageBytes, {
            contentType: 'image/png',
            upsert: true
          });

        if (uploadError) {
          console.error("Failed to upload sigil cover:", uploadError);
        } else {
          const { data: publicUrlData } = supabaseClient.storage
            .from('assets')
            .getPublicUrl(filePath);
          coverAsset = publicUrlData.publicUrl;
        }
      } catch (err) {
        console.error("Failed to decode/upload sigil cover:", err);
      }
    }

    const sigilRecord: any = {
      id: sigilId,
      label: payload.label,
      description: payload.description ?? '',
      tier: payload.tier ?? 1,
      cover_asset: coverAsset,
      texture_key: payload.texture_key,
      type: derivedType,
      element: normalizedElement,
      augmentor_type: normalizedAugmentorType,
      position_type: normalizedPositionType,
      form_type: normalizedFormType,
      sigil_type: derivedSigilType,
      element_id: normalizedElementId,
      base_hit_damage: payload.base_hit_damage ?? 100,
      shape_type: derivedSigilType === 'form' ? (payload.shape_type ?? null) : null,
      radius_tiles: derivedSigilType === 'form' ? (payload.radius_tiles ?? null) : null,
      penetration_count: derivedSigilType === 'form' ? (payload.penetration_count ?? null) : null,
      hit_damage_multiplier: derivedSigilType === 'form' ? (payload.hit_damage_multiplier ?? null) : null,
      tick_damage_multiplier: derivedSigilType === 'form' ? (payload.tick_damage_multiplier ?? null) : null,
      interval_multiplier: derivedSigilType === 'form' ? (payload.interval_multiplier ?? null) : null,
      duration_multiplier: derivedSigilType === 'form' ? (payload.duration_multiplier ?? null) : null,
      initial_speed_multiplier: derivedSigilType === 'form' ? (payload.initial_speed_multiplier ?? null) : null,
      acceleration_multiplier: derivedSigilType === 'form' ? (payload.acceleration_multiplier ?? null) : null,
      max_speed_multiplier: derivedSigilType === 'form' ? (payload.max_speed_multiplier ?? null) : null,
      base_lifetime_seconds: derivedSigilType === 'form' ? (payload.base_lifetime_seconds ?? null) : null,
    };

    let newSigil: any;
    if (previousId && previousId !== sigilId) {
      const { data: conflict } = await supabaseClient
        .from('sigils')
        .select('id')
        .eq('id', sigilId)
        .maybeSingle();

      if (conflict) {
        throw new Error(`A sigil with ID "${sigilId}" already exists.`);
      }

      const { data: insertedSigil, error: insertError } = await supabaseClient
        .from('sigils')
        .insert([sigilRecord])
        .select()
        .single();

      if (insertError) throw insertError;

      // Re-point foreign keys before deleting the old sigil row (prevents ON DELETE CASCADE loss)
      const { error: exErr } = await supabaseClient
        .from('training_examples')
        .update({ sigil_id: sigilId })
        .eq('sigil_id', previousId);
      if (exErr) throw exErr;

      const { error: ovErr } = await supabaseClient
        .from('sigil_effect_overrides')
        .update({ sigil_id: sigilId })
        .eq('sigil_id', previousId);
      if (ovErr) throw ovErr;

      const { error: scErr } = await supabaseClient
        .from('schemas')
        .update({ center_slot: sigilId })
        .eq('center_slot', previousId);
      if (scErr) throw scErr;

      const { error: delError } = await supabaseClient
        .from('sigils')
        .delete()
        .eq('id', previousId);
      if (delError) throw delError;

      newSigil = insertedSigil;
    } else {
      const { data: upsertedSigil, error: saveError } = await supabaseClient
        .from('sigils')
        .upsert([sigilRecord], { onConflict: 'id' })
        .select()
        .single();

      if (saveError) throw saveError;
      newSigil = upsertedSigil;
    }

    return new Response(JSON.stringify({ data: newSigil }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error) {
    console.error('Error creating sigil:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }
});
