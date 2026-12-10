import { notFound } from 'next/navigation';
import OrderDesk from '../../winkel/oliebollen/OrderDesk';
import ShopClient from '../../oliebollenshop/ShopClient';
import StoreShop from '../../winkel/oliebollen/StoreShop';
import { emptyConfig, SHOPS } from '../../oliebollenshop/model';
export default async function Page({ searchParams }: { searchParams: Promise<{ shop?: string; winkel?: string; api?: string; ipad?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  const query = await searchParams;
  const ipadStore = SHOPS.find(s => s.id === query.ipad)?.id;
  if (query.winkel) return <StoreShop config={emptyConfig(2026)} stores={SHOPS.map(s => s.id)} overviewStores={ipadStore ? [ipadStore] : SHOPS.map(s => s.id)} initialStore={ipadStore} preview={!query.api} />;
  return query.shop ? <ShopClient config={emptyConfig(2026)} preview /> : <OrderDesk year={2026} previewOnly previewStore={ipadStore} />;
}
