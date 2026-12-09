# src/lib

- Card invoice pre-launch suggestions come from `src/lib/cardSuggest.ts` (sheet value > rules > history of already-launched card purchases by merchant) and only prefill the review screen; nothing is posted without the user's Lançar.
- `ofx_import_rules.origin` separates rules: read them through `rulesForOrigin` in `src/lib/ofxMatch.ts` — bank statement flows use only `extrato` rules, card invoices use `cartao` rules first and then `extrato`; "Lembrar desta escolha" always saves `cartao` — card choices must never change bank suggestions.
- Recipe catalog status, margin bands and recipe duplication derive from `src/lib/factoryRules.ts` (`recipeCatalog`, `canReceiveCopy`, `recipeCopy`); duplication only targets products whose recipe has no items — one source for costs and no overwrite of filled recipes.
- Purchase order drafting and delivery alerts derive from `src/lib/purchaseOrderRules.ts` (`blankItem`, `addableIngredients`, `deliveryDelayDays`): one line per ingredient per order and lateness only for sent orders past the expected date — keeps manual and suggested orders identical and never stores a derived status.
