/** Shows stored audit actions in the reader's language. */
export function auditText(action: string, t: (k: string) => string, table: (id: string) => string) {
  const words: [RegExp, string][] = [[/^receipt settings updated/, 'receiptSettings'], [/^staff owner created/, 'aStaffOwner'], [/^staff added/, 'aStaffAdded'], [/^staff PIN changed/, 'aStaffPin'], [/^staff edited/, 'aStaffEdit'], [/^staff deactivated/, 'aStaffOff'],
    [/\((owner|manager|cashier|waiter|kitchen)\)/, '$'], [/^close shift, difference/, 'closeShift'], [/open tables/, 'openCount'], [/^add expense/, 'aAddExp'], [/^edit expense/, 'aEditExp'],
    [/^delete expense/, 'aDelExp'], [/^price/, 'price'], [/^add table/, 'addTable'], [/^edit table/, 'aEditTable'], [/^archive table/, 'archive'],
    [/^wipe data/, 'wipe'], [/^restore backup/, 'restore'], [/^approve guest order/, 'approve'], [/^reject guest order/, 'reject'],
    [/^answer waiter call/, 'answered'], [/^new table code/, 'newCode'], [/^payroll updated/, 'payroll'], [/^transfer/, 'transfer'], [/^merge/, 'merge'], [/^void/, 'void'],
    [/\b(water|electricity|generator|rent|equipment|supplies)\b/, '$']];
  return words.reduce((s, [re, k]) => s.replace(re, m => k === '$' ? (m.startsWith('(') ? `(${t(m.slice(1, -1))})` : t(m)) : t(k)), action).replace(/\bt\d+\b/g, table).replace('>', ' ← ');
}
