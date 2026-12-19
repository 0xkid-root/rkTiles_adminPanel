const fs=require('fs');
let s=fs.readFileSync('components/admin/inventory/inventory-view.tsx','utf8');
// move highlighted/auto open logic after rows definition
const bad = `  const historyQuery = useQuery({
    queryKey: ['inventory', 'history', historyFor?._id, historyPage],
    enabled: Boolean(historyFor),
    queryFn: () => inventoryService.getHistory(historyFor!._id, { page: historyPage, limit: 10 }),
  });

  useEffect(() => {
    if (autoOpenedHistory || !highlightedProductId) return;
    const match = rows.find((item) => item._id === highlightedProductId);
    if (match) {
      setHistoryPage(1);
      setHistoryFor(match);
      setAutoOpenedHistory(true);
    }
  }, [rows, highlightedProductId, autoOpenedHistory]);`;
if(!s.includes(bad)){ console.log('NOTFOUND'); process.exit(1); }
s=s.replace(bad, `  const historyQuery = useQuery({
    queryKey: ['inventory', 'history', historyFor?._id, historyPage],
    enabled: Boolean(historyFor),
    queryFn: () => inventoryService.getHistory(historyFor!._id, { page: historyPage, limit: 10 }),
  });`);

const anchor = `  const summary = summaryQuery.data?.data;
  const rows = listQuery.data?.data || [];
  const pagination = listQuery.data?.pagination;
  const totalPages = pagination?.totalPages || 1;`;
if(!s.includes(anchor)){ console.log('NOTFOUND2'); process.exit(1); }
s=s.replace(anchor, anchor + `

  useEffect(() => {
    if (autoOpenedHistory || !highlightedProductId) return;
    const match = rows.find((item) => item._id === highlightedProductId);
    if (match) {
      setHistoryPage(1);
      setHistoryFor(match);
      setAutoOpenedHistory(true);
    }
  }, [rows, highlightedProductId, autoOpenedHistory]);`);
fs.writeFileSync('components/admin/inventory/inventory-view.tsx',s);
console.log('OK');
