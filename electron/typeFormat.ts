export function format1CType(rawTypes: string[], stringLen?: string, numDigits?: string, numFrac?: string): string {
  if (!rawTypes || rawTypes.length === 0) return 'Произвольный';
  const mapped = rawTypes.map((t) => {
    if (t === 'xs:string') return stringLen ? `Строка (${stringLen})` : 'Строка';
    if (t === 'xs:decimal') {
      if (numDigits) return `Число (${numDigits}, ${numFrac ?? '0'})`;
      return 'Число';
    }
    if (t === 'xs:boolean') return 'Булево';
    if (t === 'xs:dateTime') return 'Дата';
    if (t === 'v8:ValueTable') return 'ТаблицаЗначений';
    if (t === 'v8:ValueListType') return 'СписокЗначений';
    if (t === 'v8:ValueTree') return 'ДеревоЗначений';
    if (t === 'v8:StandardPeriod') return 'СтандартныйПериод';
    const clean = t.replace(/^cfg:/, '').replace(/^dcsset:/, '');
    return clean
      .replace(/^CatalogRef\./, 'СправочникСсылка.')
      .replace(/^CatalogObject\./, 'СправочникОбъект.')
      .replace(/^DocumentRef\./, 'ДокументСсылка.')
      .replace(/^DocumentObject\./, 'ДокументОбъект.')
      .replace(/^EnumRef\./, 'ПеречислениеСсылка.')
      .replace(/^ChartOfCharacteristicTypesRef\./, 'ПланВидовХарактеристикСсылка.')
      .replace(/^ChartOfAccountsRef\./, 'ПланСчетовСсылка.')
      .replace(/^DynamicList$/, 'ДинамическийСписок')
      .replace(/^DefinedType\./, 'ОпределяемыйТип.');
  });
  return mapped.join(', ');
}
