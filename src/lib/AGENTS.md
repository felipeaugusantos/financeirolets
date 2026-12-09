# src/lib

- Card invoice pre-launch suggestions come from `src/lib/cardSuggest.ts` (sheet value > rules > history of already-launched card purchases by merchant) and only prefill the review screen; nothing is posted without the user's Lançar.
- `ofx_import_rules.origin` separates rules: read them through `rulesForOrigin` in `src/lib/ofxMatch.ts` — bank statement flows use only `extrato` rules, card invoices use `cartao` rules first and then `extrato`; "Lembrar desta escolha" always saves `cartao` — card choices must never change bank suggestions.
