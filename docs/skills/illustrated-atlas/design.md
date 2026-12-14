# Illustrated Atlas design guide

Theorama looks like a field guide laid open on a dark desk. Its pictures carry the surprise. Its paper, type, and controls make the site easy to read and use. A visitor can recognize the same hand in a small search field, an illustrated spread, and a nearly empty writing sheet.

Use the [homepage reference](references/atlas-home.jpg) to judge the weight of the dark surround, the size of the artwork, and the quiet space around the title. The [Notebook reference](references/writing-sheet.jpg) shows how little ornament a working surface needs.

## Begin with the destination

Find out what a person comes to do. Note the main action, the information needed to choose it, and what happens after it. In an existing site, follow that path once before changing its appearance. Record the things another implementation could easily lose, such as a filter encoded in the URL, a selected date, inline validation, a draft, browser Back, or focus returning to a trigger.

Decide where the site should invite lingering and where it should support scanning. A gallery landing page can afford a narrative painting. A reservation form may need only an engraved herb in its heading, legible time slots, and one ribbon-coloured confirmation button. Use the project’s terminology on buttons and in navigation. Introduce an actual book, page counter, personalized settings, or navigation rail when the brief calls for that behavior.

### Worked example · A ceramics studio’s booking flow

The studio has a cobalt wordmark, a horizontal date picker, a sticky booking summary, and errors beside each field. Its owner asks for the feel of a printmaker’s workshop. Draw the potter’s hands opening a bowl, with carved lines circling the clay. Use the studio’s cobalt for the binding and warm stock for the existing summary. Leave the dates in their familiar positions. Give the selected date a visible outline and checkmark. Keep the booking button’s wording, submission handler, pending state, and duplicate-submit protection.

Try the sold-out class and a failed submission. The visitor should still be able to choose a different date, read the error beside its field, and recover the entered details. The flat summary sheet, engraved hands, and cobalt rule can carry the style through the whole journey.

## Materials, light, and color

Think in terms of construction. The desk is the broadest dark surface. Cloth binds the navigation or outer cover. Paper carries the content. Ink carries meaning. A brass rule joins or separates two surfaces. Most views need just one metal detail in any given area.

| Role | Paper theme | Application |
| --- | --- | --- |
| Desk | Pine green `#203B36` | Main surround, negative space between groups |
| Binding | Oxblood `#43272B` | Spine, shared drawer header, outer book cover |
| Paper and ink | `#F5EFDF` and `#252B23` | Reading, forms, plates, primary text |
| Secondary ink and rule | `#676A60` and `#CEC4AA` | Captions, dividers, ruled lines |
| Ribbon and pale lettering | `#782E34` and `#F5EAD0` | Principal action or a real place marker |
| Brass and seam | `#805B2B` and `#B99A60` | Dark engraving on paper and the stitched edge of cloth |
| Gold on dark | `#DFC38A` | Icons and fine accents against the binding |

The optional **After hours** palette pairs `#252B26` paper with `#EDE9DC` ink, `#192924` desk, and `#CFAF77` brass. **Rosewater** uses `#F8EEEC` paper, `#4B3033` ink, `#3C3037` desk, and `#835049` brass. Assign colors by role so that changing the sheet also changes the ink, rule, and focus treatment. For a custom brand, substitute its deep color for the binding and its strongest legible accent for the ribbon. Preserve the established meanings of warnings, errors, and success.

**Surfaces.** Cross two fine, low-opacity repeating gradients on cloth. Use a single, much fainter fibre direction on paper. At reading size the lettering should catch the eye before the texture. A hairline around a plate and one offset paper edge can describe the entire object. Keep cast shadows close to the sheet. A wide halo gives a row of cards the weight of separate floating windows.

**Edges.** Use a narrow double rule or an engraved corner where the object warrants a frame. Give long reading surfaces generous inner margins. Save torn fibres for loose sheets. A bound page has a fold at the spine and a clean fore edge. Put texture, decorative borders, and irregular masks on a background or pointer-transparent pseudo-element so the hit area, selection, and focus ring stay intact.

For a small paper surface, reuse the destination’s theme tokens. This treatment fits a booking summary without changing its markup or events. A four-pixel rhythm is enough to suggest fibres. Check it at normal zoom with the real text.

```css
.booking-summary {
  color: var(--text-primary, #252b23);
  background-color: var(--surface-reading, #f5efdf);
  background-image: repeating-linear-gradient(
    2deg, transparent 0 3px, rgb(113 92 45 / 2%) 3px 4px
  );
  border: 1px solid var(--border-subtle, #cec4aa);
  box-shadow: 0 2px 0 var(--paper-edge, #b9aa8c);
}
```

## Lettering and composition

| Voice | Theorama reference | Use |
| --- | --- | --- |
| Display | Instrument Serif, regular and italic | A short title with one expressive italic phrase, or a printed plate caption |
| Working text | DM Sans or the project’s UI face | Instructions, controls, filters, results, and small labels |
| Reading text | A comfortable book serif such as Georgia, or the reader’s chosen face | Long passages and the author’s letter |
| Markings | DM Mono | Folios, counts, and compact technical values |
| Handwriting | Caveat | An actual signature or user-selected writing face |

A useful desktop starting point is a 56–85 px display title, 26–37 px card titles, and 16–18 px reading text with roughly 1.5–1.7 line spacing. Fit the type to the longest real title and the smallest supported screen. Give small labels enough weight to hold their shape on paper. Put long copy on a quiet field. Keep captions as selectable text outside painted images.

Establish the first thing to see, the next thing to read, and the action to take. On the opening spread, a pale title leaf balances a dense, dark illustration across the binding. Below it, a narrow index sits beside a regular grid of smaller plates. In a dense table, that hierarchy can come from a strong title, a fine rule over column headings, and a single accent on the selected row. Use the empty space where a piece of furniture would have a margin. Decorative labels and numbering should earn their place by helping a person navigate or understand content.

## Direct a family of illustrations

Start from the subject of the product. Pick a concrete object, give it one revealing action, and make the result readable in silhouette. The Tide Watch faces The Tide Bearer because a beam leaving the lighthouse leads the eye into the whale’s sea. A workshop directory might pair a block cutter’s hand with the first print lifted from the block. An observatory might use its own telescope, recognizable by its distinctive mount. [See the paired lighthouse and whale prints.](references/facing-pages.jpg)

Use a hand-coloured woodcut as the common medium. Let carved lines follow the form. Reserve dense hatching for shadow, exposed flax paper for light, and a few broad ink shapes for distance. Work in pine, petrol teal, ochre, parchment, and restrained rust, or translate that light-to-dark relationship to the brand palette. Choose one dominant silhouette and one small discovery. Tarot-like composition comes from symbolic scale, stillness, and deliberate placement. Choose symbols that make sense in the project’s own world.

**Example illustration brief for a coastal walking guide**

> A full-bleed landscape print for a coastal walking guide. A curlew lifts from the reeds as the tide reaches a half-submerged marker. Face the bird toward the facing map. Hand-cut contours, hatching along the wing, dark petrol-green water, flax-paper highlights, one rust-red accent. Keep the bird and marker distinct at thumbnail size. Supply a flat, unlettered 3:2 illustration. The interface supplies the frame and caption.

For a series, repeat the stock, ink family, mark-making, and level of detail. Vary the subject, scale, viewpoint, and negative space. For facing images, sketch the pair together. Align a horizon or direct light across the gutter, give each page a complete composition, and inspect both individually in the phone layout. Keep key details away from the hinge and any overlay. Where accurate products, people, or diagrams matter, preserve the source facts and proportions. An engraving can sit alongside a required photograph.

**Prepare the actual slots.** The reference book uses near-3:2 plates at 1480 × 987 and 720 × 480. Catalog windows are wider and list thumbnails can be upright. Inspect each crop and supply a separate composition when the focal point disappears. Export detailed plates as responsive raster assets such as WebP. Use CSS or a small vector for rules, corners, and control icons. Set intrinsic dimensions, prioritize the opening image, and load later spreads on demand. Describe meaningful images in alt text and give purely decorative flourishes an empty alternative.

## Carry the style through the interface

| Surface | Treatment | Behavior to retain |
| --- | --- | --- |
| Navigation and index | A cloth-bound rail with fine gold icons and plain labels. A darker index can use ruled entries and a light selected row. | Keep real destinations as links and disclose grouped choices with a button. In a custom top navigation, the same cloth and selected treatment work horizontally. |
| Catalog cards and lists | Frame the plate inside a paper margin, then align the title, short description, and metadata to the same inset. Use one stronger frame for a featured item. | Keep the primary link and any secondary toggle independent. A compact list should keep its names, filter state, and actions when thumbnails shrink. |
| Search, forms, and tables | Use an ink or brass rule, a flat input surface, and a clear text label. A selected segment can look like dark cloth set into an inset frame. | Preserve native editing, keyboard navigation, sorting, validation messages, and focus. Show selected, unavailable, and invalid states through a mark, label, or outline as well as color. |
| Utility panes | One right-hand shell with an oxblood header, close control, brass seam, and scrollable paper body. About can use a framed author plate and signed letter. Appearance can show actual samples on swatches. | Share placement, opening motion, and focus handling across related utilities. Where the target uses a route, inline editor, or custom dialog, apply the materials to that container. |
| Writing surfaces | Place a flat, lightly ruled sheet with a visibly deckled edge on cloth. Leave a calm margin between the irregular edge and the caret. | Keep tools and save status reachable as text scrolls. Preserve drafts, selection, recovery actions, and any existing backup path. Fit the editor to the visible viewport when the phone keyboard opens. |

Use the same drawing language for interactive states. A pressed ribbon can lose its small offset shadow. A selected swatch can gain a check and an outer rule. A focused edge tab needs an outline visible on both the paper and the painting. Keep utility labels legible when a user changes the display or reading face.

## Interaction details for an atlas-style project

**Hero book.** On the opening spread, show the introduction on the left and one painting on the right. On later spreads, both facing pages carry distinct illustrations. Center a previous and next chevron on the book’s outer edges. The reference uses a 24 × 50 px visible tab inside a 44 × 50 px button. Disable Previous on the opening spread and Next at the end. After leaving the opening, show Home at the upper left. A ribbon at the upper right reads current spread / total. Home returns to the opening spread without navigating away from the site.

A stiff leaf pivots around the spine. On a forward turn its back carries the incoming left illustration. On a reverse turn that same back lifts off the facing page. The reference takes about 720 ms for a desktop turn and 470 ms for the shorter phone turn. Decode both destination images before changing the counter. On failure, keep the current spread navigable and provide a retry. With rapid input, settle on the latest requested spread. Support native button activation, Left/Right and Home while the book controls have focus, and a concise announcement of the new position. Reduced motion presents the finished spread immediately.

**Reading and overlays.** The hero gallery and long-form reader serve different tasks. If the brief includes both a paginated reader and a scrolling article, share one content source and retain the reader’s passage across view or type changes. Keep the text available while the enhanced view loads. A modal utility should focus inside on open, contain Tab, and restore focus and page position on close. Theorama’s utilities dismiss with Escape or the backdrop. Its full reader exits through Close or browser Back. Apply the destination’s dismissal and unsaved-work rules to each surface.

**Responsive layout.** In Theorama the desktop spine becomes a header at 900 px and the catalog’s primary actions move to a bottom dock at 600 px. The subject index collapses and facing images stack at a readable width. A desktop utility occupies about 44% of the viewport, bounded between 500 and 680 px, and takes the full width on a narrow phone. Choose the transitions where the destination’s content runs out of room. Reserve space for a fixed dock and device safe areas. Check a long label, an open keyboard, and a focused last control at the bottom of the panel.

## Review the result

| Try this | Look for | Adjust if needed |
| --- | --- | --- |
| Hide the main illustration. | Navigation, controls, and the paper hierarchy still belong to the same site. | Carry a material or ink treatment into the shell and utility surfaces. |
| Look at the actual thumbnail and both pages together. | Each subject reads at a glance and the pair has a visual relationship. | Simplify the silhouette, change the crop, or redirect the light. |
| Read the busiest screen at phone width and enlarged text. | Labels wrap, primary actions stay reachable, and borders clear the content. | Reduce ornament and fixed dimensions before reducing text size. |
| Use only the keyboard, then enable reduced motion. | Focus stays visible, overlays return it correctly, and each transition reaches an intelligible final state. | Correct focus order, contrast, or the static state and try the same path again. |
| Interrupt a real task. | A delayed image, failed save, or quick reversal leaves the last usable content and an honest status. | Commit the visible state after its data is ready and keep recovery close to the affected control. |

For a transfer to another product, repeat the primary task recorded at the start. A restaurant customer should still be able to choose a time and submit a booking. A dashboard operator should still be able to sort a table and reopen the correct record. Those outcomes are the final test of how well the art direction fits.
