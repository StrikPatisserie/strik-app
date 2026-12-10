import { notFound } from 'next/navigation';
import OrderDesk from '../../winkel/oliebollen/OrderDesk';
import ShopClient from '../../oliebollenshop/ShopClient';
import { emptyConfig, SHOPS } from '../../oliebollenshop/model';
export default async function Page({ searchParams }: { searchParams: Promise<{ shop?: string; winkel?: string; api?: string; ipad?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  const query = await searchParams;
  const ipadStore = SHOPS.find(s => s.id === query.ipad)?.id;
  return query.shop ? <ShopClient config={emptyConfig(2026)} preview /> : <div data-app-frame className="app-frame min-h-dvh"><main data-app-content><OrderDesk year={2026} previewOnly previewStore={ipadStore} startNewOrder={Boolean(query.winkel)} /></main></div>;
}
