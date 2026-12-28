import { localDate, ShopError } from '../../../oliebollenshop/model';
import { errorResponse, json, mutateStore, readStore, requestBody } from '../../../oliebollenshop/server';
import { readShopDelivery } from '../../../oliebollenshop/shopDelivery.server';
import { saveCounts, shopCountSheet, type CountInput } from '../../../oliebollenshop/shopForecast';
import { pickupContext } from '../afhalen/context';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { store, date, year } = await pickupContext();
    if (new URL(request.url).search) throw new ShopError('Open de telling voor je eigen vestiging.', 403);
    const [state, delivery] = await Promise.all([readStore(year, store), readShopDelivery(year, date, store)]);
    return json(shopCountSheet(state, date, delivery));
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { profile, store, date, year } = await pickupContext();
    const body = await requestBody(request);
    const { id, revision, counts } = body;
    if (new URL(request.url).search || body.store !== store || body.date !== date ||
        Object.keys(body).some(key => !['store', 'date', 'id', 'revision', 'counts'].includes(key))) {
      throw new ShopError('Je kunt alleen de telling van vandaag voor je eigen vestiging opslaan.', 403);
    }
    if (typeof id !== 'string' || typeof revision !== 'number' || !Number.isSafeInteger(revision) ||
        !counts || typeof counts !== 'object' || Array.isArray(counts)) throw new ShopError('Controleer de telling.');
    const delivery = await readShopDelivery(year, date, store);
    const saved = await mutateStore(year, store, profile.id, state => {
      const now = new Date();
      if (localDate(now) !== date) throw new ShopError('De dag is voorbij. Open de telling opnieuw.', 409);
      if (state.actions.includes(id)) return state;
      const { rows } = shopCountSheet(state, date, delivery);
      const input: CountInput = {};
      for (const [key, count] of Object.entries(counts)) {
        const row = rows.find(r => r.id === key);
        if (!row || !count || typeof count !== 'object' || Array.isArray(count)) throw new ShopError('Controleer de telling.');
        if (row.delivered !== count.delivered) throw new ShopError('De levering is gewijzigd. Haal de telling opnieuw op.', 409);
        // Only the two counts are editable. A delivery always comes from the server.
        input[row.id] = { delivered: row.delivered, returned: count.returned, short: count.short };
      }
      return saveCounts(state, date, input, delivery, revision, id, now.toISOString(), profile.full_name || profile.email);
    });
    return json(shopCountSheet(saved, date, delivery));
  } catch (error) { return errorResponse(error); }
}
