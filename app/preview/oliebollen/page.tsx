import { notFound } from 'next/navigation';
import OrderDesk from '../../winkel/oliebollen/OrderDesk';
import ShopClient from '../../oliebollenshop/ShopClient';
import { emptyConfig } from '../../oliebollenshop/model';
export default async function Page({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (await searchParams).shop ? <ShopClient config={emptyConfig(2026)} preview /> : <OrderDesk year={2026} previewOnly />;
}
