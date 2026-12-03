import { NewsAttachmentDeliveryService } from './news-attachment-delivery.service';

const GATE_A = '11111111-1111-4111-8111-111111111111';
const GATE_B = '33333333-3333-4333-8333-333333333333';
const MEDIA = '22222222-2222-4222-8222-222222222222';

describe('NewsAttachmentDeliveryService.lockedGateIds', () => {
  const service = new NewsAttachmentDeliveryService({
    read: jest.fn(),
  });

  it('lists gates of files whose media ID was withheld, once each', () => {
    const document = {
      content: {
        type: 'doc',
        content: [
          { type: 'attachment', attrs: { gateId: GATE_A } },
          { type: 'attachment', attrs: { gateId: GATE_A } },
          {
            type: 'contentGate',
            attrs: { gateId: GATE_B },
            content: [{ type: 'attachment', attrs: { gateId: GATE_B } }],
          },
          {
            type: 'attachment',
            attrs: { mediaId: MEDIA, label: 'Open', gateId: GATE_B },
          },
        ],
      },
    };
    expect(service.lockedGateIds(JSON.stringify(document))).toEqual([
      GATE_A,
      GATE_B,
    ]);
  });

  it('returns nothing for an ungated document', () => {
    const document = {
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    };
    expect(service.lockedGateIds(JSON.stringify(document))).toEqual([]);
  });
});
