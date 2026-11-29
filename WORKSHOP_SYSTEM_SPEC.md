# Workshop System Specification & Architecture

## 1. Overview & Core Philosophy

The **Workshop** (Atelier) is the core glyph-crafting laboratory in *Glyph Mania*. It provides an interactive drawing canvas where players compose, analyze, refine, and test spell glyphs before bringing them into combat or testing grounds.

The system is governed by a strict separation between:
1. **The Active Glyph (`activeGlyph`)**: The glyph currently loaded and displayed on the drawing pad.
2. **The Workshop Draft (`workshopDraft`)**: The player's ongoing private draft slot stored in local persistence.
3. **The Selected Glyphs (`selectedGlyphs`)**: A multi-selection list used exclusively for bulk operations or launching into the **Testing Ground**.

---

## 2. Glyph State Machine (`state`)

Workshop glyphs utilize a single unified `state` field:

```typescript
export type GlyphState = 'draft' | 'editing' | 'saved';
```

### State Definitions & Transitions
| State | Description | Transition Triggers |
| :--- | :--- | :--- |
| **`draft`** | A brand new formation drawn on the pad or saved locally. It has not yet been permanently saved to the cloud/database. | Initialized on workshop entry; stays `draft` until saved via `save-glyph` API. |
| **`editing`** | A previously `saved` glyph that was loaded onto the canvas and has received modifications (stroke additions, deletions, or sigil changes). | Triggers automatically on the first stroke change (`onStrokesChange`) after loading a `saved` glyph. |
| **`saved`** | An immutable or persisted glyph stored in the Supabase database. | Set when a glyph is loaded from the remote catalog or successfully saved/updated. |

### Database Schema Constraint
The database mirrors this contract via migration `20261010000000_add_glyph_state.sql`:
```sql
ALTER TABLE glyphs 
ADD COLUMN state TEXT DEFAULT 'saved' CHECK (state IN ('draft', 'editing', 'saved'));
```

---

## 3. Workshop Entry, Active Glyph & Draft Lifecycle

### 3.1 Initializing on Workshop Entry
When the player opens `WorkShopScene`:
1. **Check Existing Session**:
   - If a persistent `workshopDraft` exists with drawing strokes, it is restored to the canvas as the `activeGlyph`.
   - If the previous session was empty (zero strokes drawn), the blank draft is deleted to prevent orphan cards.
2. **Fresh Draft Creation**:
   - If no valid draft exists, an empty draft named `"Unnamed Draft"` is generated with a unique ID and `state: 'draft'`.
   - It is marked as the `activeGlyph` (`activeGlyphId`) and shown under the **Workshop Draft** section of the catalog.

### 3.2 Loading a Saved Glyph from the Catalog
When the player clicks **"Load into Pad"** on a saved or public glyph:
- **Instant Seamless Loading**: The glyph loads directly into the canvas. Overwrite warning modals are removed to ensure fluid gameplay.
- **Independence from Draft**: Loading a saved glyph makes it the `activeGlyph`, but does **NOT** overwrite or delete the player's separate `workshopDraft`.
- **Canvas Synchronization**: Vector strokes are rendered onto the Atrament canvas, and live stroke state is updated.
- **State Initialization**: The loaded glyph enters the workshop in `saved` state.

### 3.3 Leaving the Workshop
- **Transitioning to `TESTING_GROUND`**: The `activeGlyph` and session strokes are preserved so the player can immediately test the exact spell they just configured.
- **Transitioning to Any Other Screen (e.g. `MAIN_MENU`)**: The active drawing pad session is reset. If the draft had no drawn strokes, it is discarded.

---

## 4. Visual Selection & Catalog UI Rules

### 4.1 The Active Glyph Overlay (Green / Cyan Highlight)
- **Visual Rule**: ONLY the currently active glyph (`glyph.id === activeGlyphId`) displays the vibrant cyan/green border and soft glow:
  - `border: 2px solid var(--color-accent, #00ced1)`
  - `background: rgba(0, 206, 209, 0.08)`
  - `boxShadow: 0 0 10px rgba(0, 206, 209, 0.3)`
- Because loaded glyphs do not overwrite `workshopDraft`, only a single card in the entire catalog holds this active state at any given moment.

### 4.2 Multi-Selection for Testing Grounds (Gold Highlight)
- **Selection Isolation**: The `activeGlyph` is decoupled from the selection list. The selection toolbar and batch controls only appear when one or more glyphs are explicitly selected (`selectedGlyphs.length > 0`).
- **Visual Rule**: Selected cards receive the amber/gold border:
  - `border: 2px solid var(--color-primary, #b8860b)`
  - `background: rgba(184, 134, 11, 0.08)`
- **Interaction Modes**:
  - *Standard Mode (`selectedGlyphs.length === 0`)*: A single click opens the **Glyph Details Modal**. Long-press or double-click enters selection mode.
  - *Selecting Mode (`selectedGlyphs.length > 0`)*: Single clicks toggle selection on/off for cards.

### 4.3 Entering Testing Grounds
When launching the Testing Grounds:
- The `activeGlyph` is dynamically prepended as the primary (first) spell on the player's hotbar.
- Any additional glyphs chosen in `selectedGlyphs` follow in sequence.

---

## 5. Saving System & Backend Functions

### 5.1 Save Glyph Modal Behavior
The modal operates with reactive state synchronization:
1. **Solidity Pre-check**: Live machine learning / geometric analysis checks if the glyph has a closed perimeter and required effector/augmentor sigils before permitting saves.
2. **Metadata Input**: Name, description, element, and tier fields are bound to local form state.

### 5.2 Edge Function Routing
- **New Draft (`activeGlyph.state === 'draft'`)**:
  - Calls `saveGlyphApi()` -> Invokes `save-glyph` Supabase Edge Function.
  - Creates a new record in `glyphs` table and uploads cover asset screenshot.
- **Existing Glyph (`activeGlyph.state !== 'draft'`)**:
  - Calls `editGlyphApi()` -> Invokes `edit-glyph` Supabase Edge Function.
  - Updates the existing record in-place by `id`, saving modified compositions and updated preview assets without creating duplicate items.
  - Moves the state from `editing` back to `saved`.
