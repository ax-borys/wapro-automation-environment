// 20 demo pending orders for the dev-only pending-orders simulation.
// Order 1 has exactly one unlinked item; every other order is fully linked.
// Orders 5, 9, 14 and 18 require an invoice; the rest a receipt.
import type {
   LabOrder,
   LabPosition,
} from '@/app/lab/order-card/_lab/demo-orders';

type Product = {
   key: string;
   title: string;
   unitCents: number;
   tax: number;
   wapro: string;
};

const catalog: Array<Product> = [
   {
      key: 'paste',
      title: 'Trutka na myszy i szczury – pasta 1 kg, brodifakum',
      unitCents: 5990,
      tax: 23,
      wapro: 'Pasta Brodifakum 1 kg',
   },
   {
      key: 'station',
      title: 'Stacja deratyzacyjna zamykana na klucz, czarna',
      unitCents: 2999,
      tax: 23,
      wapro: 'Stacja deratyzacyjna RS-1',
   },
   {
      key: 'gel',
      title: 'Żel na karaluchy i prusaki 30 g – strzykawka',
      unitCents: 3490,
      tax: 8,
      wapro: 'Żel owadobójczy 30 g',
   },
   {
      key: 'trap',
      title: 'Pułapka na myszy drewniana, klasyczna – 4 szt.',
      unitCents: 2499,
      tax: 23,
      wapro: 'Pułapka drewniana',
   },
   {
      key: 'ants',
      title: 'Granulat na mrówki 500 g, szybko działający',
      unitCents: 2999,
      tax: 8,
      wapro: 'Granulat na mrówki 500 g',
   },
   {
      key: 'wasp',
      title: 'Spray na osy i szerszenie 750 ml, zasięg 4 m',
      unitCents: 3250,
      tax: 23,
      wapro: 'Spray na osy 750 ml',
   },
   {
      key: 'sticky',
      title: 'Płytki lepowe na myszy i owady – 10 szt.',
      unitCents: 1999,
      tax: 23,
      wapro: 'Płytki lepowe 10 szt.',
   },
   {
      key: 'blocks',
      title: 'Kostka woskowa na szczury 3 kg, bromadiolon',
      unitCents: 14_900,
      tax: 23,
      wapro: 'Kostka woskowa 3 kg',
   },
];

const unlinkedGlue: LabPosition = {
   id: 'p-glue',
   kind: 'product',
   title: 'Klej na myszy i szczury w tubie 135 g',
   offerExternalId: '17299910455',
   quantity: 1,
   priceCents: 2299,
   tax: 23,
   linkedProducts: [],
};

const people: Array<[string, string]> = [
   ['Anna', 'Kowalska'],
   ['Krzysztof', 'Wiśniewski'],
   ['Ewa', 'Nowak'],
   ['Piotr', 'Lewandowski'],
   ['', ''],
   ['Marta', 'Zielińska'],
   ['Tomasz', 'Wójcik'],
   ['Katarzyna', 'Kamińska'],
   ['', ''],
   ['Michał', 'Szymański'],
   ['Agnieszka', 'Woźniak'],
   ['Paweł', 'Dąbrowski'],
   ['Joanna', 'Kozłowska'],
   ['', ''],
   ['Łukasz', 'Jankowski'],
   ['Magdalena', 'Mazur'],
   ['Grzegorz', 'Krawczyk'],
   ['', ''],
   ['Barbara', 'Piotrowska'],
   ['Jakub', 'Grabowski'],
];

const companies = [
   'Agro-Serwis Kamiński Sp. z o.o.',
   'Zakład Usług Komunalnych „Czysta Gmina”',
   'Piekarnia Rodzinna Mazur s.c.',
   'DDD-Pol Deratyzacja i Dezynsekcja Sp. j.',
];

const places: Array<[string | null, string, string, string]> = [
   ['Paczkomat KRA01M', 'ul. Długa 12', '31-147', 'Kraków'],
   [null, 'Os. Słoneczne 4/27', '62-030', 'Luboń'],
   ['Paczkomat WAW22A', 'ul. Grochowska 207', '04-077', 'Warszawa'],
   ['Paczkomat GDA05N', 'ul. Kartuska 41', '80-104', 'Gdańsk'],
   [null, 'ul. Przemysłowa 8', '35-105', 'Rzeszów'],
   ['Paczkomat POZ14M', 'ul. Głogowska 92', '60-262', 'Poznań'],
   ['Orlen Paczka – Stacja 4412', 'ul. Zwycięstwa 3', '75-028', 'Koszalin'],
   [null, 'ul. Lipowa 15A', '20-020', 'Lublin'],
];

const buyerNotes = new Map([
   [
      2,
      'Proszę o dołączenie papierowej instrukcji i karty charakterystyki (SDS) – administracja budynku tego wymaga. Paczkę proszę zostawić u sąsiada spod 4/25.',
   ],
   [7, 'Proszę zapakować dyskretnie, dziękuję.'],
   [9, 'Faktura na firmę, dane w formularzu Allegro. Dostawa w godz. 7–15.'],
   [
      12,
      'Czy mogę prosić o wysyłkę jeszcze dziś? Mamy wysyp myszy w magazynie.',
   ],
]);

const sellerNotes = new Map([
   [2, 'Dołożyć SDS + instrukcję. Stały klient – gratis rękawice.'],
   [14, 'Sprawdzić NIP w GUS przed wystawieniem FV.'],
   [16, 'Klient prosił o telefon przed wysyłką: 600 100 200.'],
]);

const invoiceOrders = new Set([5, 9, 14, 18]);
const cashOnDelivery = new Set([2, 6, 11, 15, 19]);

const position = (product: Product, quantity: number): LabPosition => ({
   id: `p-${product.key}`,
   kind: 'product',
   title: product.title,
   offerExternalId: `1723${String(catalog.indexOf(product)).padStart(2, '0')}18851`,
   quantity,
   priceCents: product.unitCents * quantity,
   tax: product.tax,
   linkedProducts: [{ name: product.wapro, quantity: 1 }],
});

const delivery = (n: number, courier: boolean): LabPosition => ({
   id: 'p-delivery',
   kind: 'delivery',
   title: courier ? 'Dostawa – kurier DPD' : 'Dostawa – InPost Paczkomat 24/7',
   offerExternalId: 'delivery',
   quantity: 1,
   priceCents: courier ? 1699 : n % 3 === 0 ? 0 : 1399,
   tax: 23,
   linkedProducts: [{ name: 'Usługa transportowa', quantity: 1 }],
});

/** 1–3 products per order with a mix of quantities and VAT rates. */
function products(n: number): Array<LabPosition> {
   const first = catalog[(n * 3) % catalog.length];
   const second = catalog[(n * 5 + 1) % catalog.length];
   const third = catalog[(n * 7 + 2) % catalog.length];
   const items = [position(first, (n % 4) + 1)];
   if (n % 3 !== 1 && second.key !== first.key) {
      items.push(position(second, (n % 2) + 1));
   }
   if (n % 5 === 0 && third.key !== first.key && third.key !== second.key) {
      items.push(position(third, 3));
   }
   return items;
}

function makeOrder(n: number): LabOrder {
   const invoice = invoiceOrders.has(n);
   const [firstName, lastName] = people[n - 1];
   const [pointName, street, postalCode, city] =
      places[(n * 3) % places.length];
   const hex = (n * 2_654_435_761).toString(16).padStart(8, '0').slice(-8);
   const items =
      n === 1 ? [position(catalog[0], 2), unlinkedGlue] : products(n);

   return {
      id: `pending-${n}`,
      externalId: `${hex}-6b${String(n).padStart(2, '0')}-11f0-9a7d-1d3c5e7a9b${String(n).padStart(2, '0')}`,
      documentType: invoice ? 'INVOICE' : 'RECEIPT',
      payment: cashOnDelivery.has(n) ? 'CASH_ON_DELIVERY' : 'PREPAID',
      status: 'RECORD',
      cancelled: false,
      recipient: {
         firstName,
         lastName,
         companyName: invoice ? companies[[5, 9, 14, 18].indexOf(n)] : '',
      },
      preparedAt: `2026-12-18T${String(7 + Math.floor(n / 2)).padStart(2, '0')}:${String((n * 17) % 60).padStart(2, '0')}:00`,
      delivery: {
         pointName,
         address: { street, postalCode, city, countryCode: 'PL' },
      },
      packages: n % 6 === 0 ? 2 : 1,
      positions: [...items, delivery(n, pointName === null)],
      fiscalNumber: null,
      receiptNumber: null,
      invoiceNumber: null,
      buyerNote: buyerNotes.get(n) ?? null,
      sellerNote: sellerNotes.get(n) ?? null,
   };
}

export const createDemoPendingOrders = (): Array<LabOrder> =>
   Array.from({ length: 20 }, (_, i) => makeOrder(i + 1));
