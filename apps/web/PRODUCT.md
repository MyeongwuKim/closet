# Wearroom product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who want to keep track of the clothes they own, rediscover clothing they have not worn recently, and reduce the effort of deciding what to wear.

## Product Purpose

Make it easy to collect and organize clothes in a personal wardrobe, and help users rediscover and use what they own. Outfit suggestions, lookbook, weather and planning reduce the friction of deciding what to wear; they support the wardrobe rather than replace it.

## Operating Context

The React application runs in mobile iOS/Android WebViews and in desktop browsers. Four existing information areas are planner, wardrobe, lookbook and settings. Clothing photos, weather, recommendations, and wear history belong to the user's account.

## Capabilities and Constraints

Preserve the existing feature set, authenticated data, routes and deep links, GraphQL contracts, native bridge contracts, recommendation credits, save/delete confirmations, and loading/error states. The user explicitly permits changing the screen compositions and interactions for the redesign. Do not invent additional product capabilities or records.

## Brand Commitments

Wearroom (웨어룸) is the existing product name. Existing wardrobe artwork and wordmark are available. UI copy is Korean. The user requests a more varied, less AI-template-like design with React UI interaction references including React Bits, Animos, Arc UI and Planes; the exact visual direction is delegated.

## Product Principles

- Make collecting clothes easy, including from other apps; do not require every item to be photographed or registered before the wardrobe can be useful.
- Make personal clothing and saved outfits the content, not interface decoration.
- Remind users of clothes they already own and have not worn recently.
- Keep everyday actions legible and immediate; do not trade an existing action for a decorative interaction.
- Preserve actual wardrobe and planner records and disclose real loading/error states.
- Give each major screen a distinct composition within a coherent navigation system.

## Accessibility & Inclusion

The user explicitly requests accessible design. Maintain keyboard operation, visible focus, semantic controls, touch-friendly targets, readable contrast, small viewport support and reduced-motion alternatives.
