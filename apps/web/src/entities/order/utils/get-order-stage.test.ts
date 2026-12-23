import type { FullOrder } from '@wae/contract';
import type { OrderModel } from '../types';
import {
   delivery,
   failure,
   fullOrder,
   item,
   orderModel,
   shipment,
   shipping,
} from './fixtures';
import { getOrderStage } from './get-order-stage';

const numbered = { draft: { fiscalNumber: 'W000001', invoiceNumber: null } };
const recorded = { status: 'RECORDED' } as const;
const oneRemoved = { positions: [item('mug', { sourceQuantity: 1 })] };

describe('getOrderStage()', () => {
   it.each<[string, Partial<FullOrder>, Partial<OrderModel>, string]>([
      ['no number yet', {}, {}, 'needs-number'],
      ['a number', {}, numbered, 'ready'],
      [
         'a fiscal number on an invoice order',
         { requiredDocumentType: 'INVOICE' },
         numbered,
         'needs-number',
      ],
      ['being recorded', {}, { ...numbered, isRecording: true }, 'recording'],
      [
         'an unlinked offer',
         { positions: [item('mug', {}, [])] },
         numbered,
         'unlinked',
      ],
      [
         'an unlinked paid delivery',
         { positions: [item('mug'), delivery(1000, null)] },
         numbered,
         'unlinked',
      ],
      [
         'an unlinked free delivery',
         { positions: [item('mug'), delivery(0, null)] },
         numbered,
         'ready',
      ],
      [
         'an unlinked item that was removed',
         {
            positions: [item('mug'), item('cup', { removedQuantity: 2 }, [])],
         },
         numbered,
         'ready',
      ],
      ['on hold', { fulfillment: shipping('SUSPENDED') }, numbered, 'on-hold'],
      [
         'nothing left',
         { fulfillment: shipping('CANCELLED') },
         numbered,
         'empty',
      ],
      ['a failed import', { importFailure: failure() }, numbered, 'outdated'],
      [
         'a dismissed failure',
         { importFailure: failure(new Date()) },
         numbered,
         'ready',
      ],
      ['cancelled', { status: 'CANCELLED' }, {}, 'cancelled'],
      ['recorded', recorded, {}, 'recorded'],
      [
         'an item removed after shipping',
         { ...recorded, ...oneRemoved, shipments: [shipment()] },
         {},
         'refund-needed',
      ],
      [
         'an item removed before shipping',
         { ...recorded, ...oneRemoved },
         {},
         'refund-needed',
      ],
      ['partly refunded', { status: 'PARTIALLY_REFUNDED' }, {}, 'partially-refunded'],
      ['refunded', { status: 'REFUNDED' }, {}, 'refunded'],
   ])('%s', (_, original, model, stage) => {
      expect(getOrderStage(orderModel(fullOrder(original), model))).toBe(stage);
   });
});
