/** Filter `or` PostgREST yang aman untuk koma, kurung, dan tanda kutip. */
export function itemSearchFilter(query: string): string {
  const escaped = query.trim().replace(/[\\"]/g, '\\$&');
  const pattern = `"%${escaped}%"`;
  return `item_name.ilike.${pattern},item_code.ilike.${pattern}`;
}
