// Demo data for the OrderCard lab. Shaped after OrderModel, flattened so each
// variation reads it directly. Prices are gross line totals in grosze.

export type LabLinkedProduct = { name: string; quantity: number };

export type LabPosition = {
   id: string;
   kind: 'product' | 'delivery';
   title: string;
   offerExternalId: string;
   quantity: number;
   priceCents: number;
   tax: number;
   linkedProducts: Array<LabLinkedProduct>;
};

export type LabOrder = {
   id: string;
   externalId: string;
   documentType: 'RECEIPT' | 'INVOICE';
   payment: 'PREPAID' | 'CASH_ON_DELIVERY';
   status: 'RECORD' | 'RECORDING' | 'RECORDED';
   cancelled: boolean;
   recipient: { firstName: string; lastName: string; companyName: string };
   preparedAt: string | null;
   delivery: {
      pointName: string | null;
      address: {
         street: string;
         postalCode: string;
         city: string;
         countryCode: string;
      };
   };
   packages: number;
   positions: Array<LabPosition>;
   fiscalNumber: number | null;
   receiptNumber: string | null;
   invoiceNumber: string | null;
   /** Left by the buyer at checkout on Allegro. */
   buyerNote: string | null;
   /** The seller's own note on the order in Allegro. */
   sellerNote: string | null;
};

const paste: LabPosition = {
   id: 'p-paste',
   kind: 'product',
   title: 'Trutka na myszy i szczury – pasta 1 kg, brodifakum',
   offerExternalId: '17234418851',
   quantity: 2,
   priceCents: 11_980,
   tax: 23,
   linkedProducts: [{ name: 'Pasta Brodifakum 1 kg', quantity: 1 }],
};

const station: LabPosition = {
   id: 'p-station',
   kind: 'product',
   title: 'Stacja deratyzacyjna zamykana na klucz, czarna – zestaw 3 szt.',
   offerExternalId: '17240092317',
   quantity: 1,
   priceCents: 8997,
   tax: 23,
   linkedProducts: [
      { name: 'Stacja deratyzacyjna RS-1', quantity: 3 },
      { name: 'Kluczyk do stacji', quantity: 1 },
   ],
};

const gel: LabPosition = {
   id: 'p-gel',
   kind: 'product',
   title: 'Żel na karaluchy i prusaki 30 g – strzykawka',
   offerExternalId: '17251187420',
   quantity: 3,
   priceCents: 10_470,
   tax: 8,
   linkedProducts: [{ name: 'Żel owadobójczy 30 g', quantity: 1 }],
};

const unlinkedTrap: LabPosition = {
   id: 'p-trap',
   kind: 'product',
   title: 'Pułapka na myszy drewniana, klasyczna – 4 szt.',
   offerExternalId: '17266630012',
   quantity: 1,
   priceCents: 2499,
   tax: 23,
   linkedProducts: [],
};

const parcelLocker = (priceCents: number): LabPosition => ({
   id: 'p-delivery',
   kind: 'delivery',
   title: 'Dostawa – InPost Paczkomat 24/7',
   offerExternalId: 'delivery',
   quantity: 1,
   priceCents,
   tax: 23,
   linkedProducts: [{ name: 'Usługa transportowa', quantity: 1 }],
});

const base = {
   cancelled: false,
   status: 'RECORD',
   fiscalNumber: null,
   receiptNumber: null,
   invoiceNumber: null,
   buyerNote: null,
   sellerNote: null,
   packages: 1,
} satisfies Partial<LabOrder>;

export const demoOrders: Array<LabOrder> = [
   {
      ...base,
      id: 'o-blocked',
      buyerNote:
         'Proszę o dyskretne zapakowanie. Jeśli nie odbiorę z paczkomatu, proszę nie wysyłać ponownie.',
      externalId: '8f2c1a40-6b1e-11f0-9a7d-1d3c5e7a9b21',
      documentType: 'RECEIPT',
      payment: 'PREPAID',
      recipient: { firstName: 'Anna', lastName: 'Kowalska', companyName: '' },
      preparedAt: '2026-12-18T09:42:00',
      delivery: {
         pointName: 'Paczkomat KRA01M',
         address: {
            street: 'ul. Długa 12',
            postalCode: '31-147',
            city: 'Kraków',
            countryCode: 'PL',
         },
      },
      positions: [paste, unlinkedTrap, parcelLocker(1399)],
   },
   {
      ...base,
      id: 'o-needs-number',
      buyerNote:
         'Dzień dobry, czy mogę prosić o dołączenie papierowej instrukcji stosowania? Zamawiam do piwnic w bloku i administracja wymaga karty charakterystyki (SDS) dla każdego produktu. Paczkę proszę zostawić u sąsiada spod 4/25, jeśli nie będzie mnie w domu. Z góry dziękuję!',
      sellerNote: 'Dołożyć SDS + instrukcję. Stały klient – gratis rękawice.',
      externalId: '2b7d90e1-6b2a-11f0-8c4e-4f6a8b0c2d43',
      documentType: 'RECEIPT',
      payment: 'CASH_ON_DELIVERY',
      recipient: {
         firstName: 'Krzysztof',
         lastName: 'Wiśniewski-Zając',
         companyName: '',
      },
      preparedAt: '2026-12-18T11:05:00',
      delivery: {
         pointName: null,
         address: {
            street: 'Os. Słoneczne 4/27',
            postalCode: '62-030',
            city: 'Luboń',
            countryCode: 'PL',
         },
      },
      packages: 2,
      positions: [gel, station, parcelLocker(1699)],
   },
   {
      ...base,
      id: 'o-ready',
      externalId: 'c40e55b2-6b33-11f0-b1d2-7a9c1e3f5b65',
      documentType: 'RECEIPT',
      payment: 'PREPAID',
      recipient: { firstName: 'Ewa', lastName: 'Nowak', companyName: '' },
      preparedAt: '2026-12-18T12:31:00',
      delivery: {
         pointName: 'Paczkomat WAW22A',
         address: {
            street: 'ul. Grochowska 207',
            postalCode: '04-077',
            city: 'Warszawa',
            countryCode: 'PL',
         },
      },
      positions: [paste, parcelLocker(1399)],
      fiscalNumber: 48_213,
   },
   {
      ...base,
      id: 'o-invoice',
      buyerNote:
         'Faktura na firmę, dane w formularzu Allegro. Dostawa w godz. 7–15.',
      sellerNote: 'Sprawdzić NIP w GUS przed wystawieniem FV.',
      externalId: '71aa3c09-6b3f-11f0-a4b7-2e5d7f9a1c87',
      documentType: 'INVOICE',
      payment: 'PREPAID',
      recipient: {
         firstName: '',
         lastName: '',
         companyName: 'Agro-Serwis Kamiński Sp. z o.o.',
      },
      preparedAt: '2026-12-18T13:17:00',
      delivery: {
         pointName: null,
         address: {
            street: 'ul. Przemysłowa 8',
            postalCode: '35-105',
            city: 'Rzeszów',
            countryCode: 'PL',
         },
      },
      packages: 3,
      positions: [
         { ...station, quantity: 4, priceCents: 35_988 },
         { ...paste, quantity: 5, priceCents: 29_950 },
         parcelLocker(2499),
      ],
   },
   {
      ...base,
      id: 'o-recorded',
      sellerNote: 'Wysłane 18.12 – nr nadania w Allegro.',
      externalId: 'e93f12d7-6b48-11f0-9f0a-5c8e0a2b4d09',
      documentType: 'RECEIPT',
      payment: 'PREPAID',
      status: 'RECORDED',
      recipient: {
         firstName: 'Piotr',
         lastName: 'Lewandowski',
         companyName: '',
      },
      preparedAt: '2026-12-18T08:12:00',
      delivery: {
         pointName: 'Paczkomat GDA05N',
         address: {
            street: 'ul. Kartuska 41',
            postalCode: '80-104',
            city: 'Gdańsk',
            countryCode: 'PL',
         },
      },
      positions: [gel, parcelLocker(1399)],
      fiscalNumber: 48_190,
      receiptNumber: 'PAR 1187/12/2026',
   },
   {
      ...base,
      id: 'o-cancelled',
      buyerNote: 'Pomyłka w zamówieniu, proszę anulować.',
      externalId: '05bc7e64-6b51-11f0-87c3-9b1d3f5a7c2b',
      documentType: 'RECEIPT',
      payment: 'CASH_ON_DELIVERY',
      cancelled: true,
      recipient: { firstName: 'Marta', lastName: 'Zielińska', companyName: '' },
      preparedAt: null,
      delivery: {
         pointName: 'Paczkomat POZ14M',
         address: {
            street: 'ul. Głogowska 92',
            postalCode: '60-262',
            city: 'Poznań',
            countryCode: 'PL',
         },
      },
      positions: [station, parcelLocker(1399)],
   },
];
