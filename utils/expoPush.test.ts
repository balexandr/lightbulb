import { sendPush } from './expoPush';

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as any;
});

describe('sendPush', () => {
  it('counts accepted phones and reports dead ones', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'error', details: { error: 'MessageRateExceeded' } }] }) });
    expect(await sendPush(['a', 'b', 'c'], { title: 't', body: 'b' })).toEqual({ sent: 1, gone: ['b'] });
  });

  it('sends in hundreds, and one bad batch does not stop the rest', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new Error('down')).mockImplementation(async (_url, init) => ({ ok: true, json: async () => ({ data: JSON.parse(init.body).map(() => ({ status: 'ok' })) }) }));
    expect(await sendPush(Array.from({ length: 150 }, (_, i) => `t${i}`), { title: 't', body: 'b' })).toEqual({ sent: 50, gone: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
