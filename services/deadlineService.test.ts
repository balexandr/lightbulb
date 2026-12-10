import AsyncStorage from '@react-native-async-storage/async-storage';

import { NewsItem } from '@/types/news';

import { deadlineService } from './deadlineService';
import { notificationService } from './notificationService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('./notificationService', () => ({
  notificationService: { scheduleReminder: jest.fn(), cancelReminder: jest.fn() },
}));

const schedule = notificationService.scheduleReminder as jest.Mock;
const cancel = notificationService.cancelReminder as jest.Mock;
const story = (url: string) => ({ id: url, url, title: 'T', source: { name: 'WHYY' }, publishedAt: new Date() }) as unknown as NewsItem;
const pennie = { item: story('a'), deadline: { date: '2026-12-15', action: 'Enroll in a Pennie health plan' } };
const rebate = { item: story('b'), deadline: { date: '2026-12-12', action: 'Apply for the rent rebate' } };

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 9, 12), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  await AsyncStorage.clear();
});
afterEach(() => jest.useRealTimers());

const ids = async () => (await deadlineService.list('philadelphia')).map(d => d.id);

it('lists soonest first, only for the reader’s city', async () => {
  await deadlineService.add([pennie, rebate], 'philadelphia');
  expect(await ids()).toEqual(['b', 'a']);
  expect(await deadlineService.list('chicago')).toEqual([]);
});

it('skips the same deadline from another story', async () => {
  await deadlineService.add([pennie], 'philadelphia');
  await deadlineService.add([pennie, { ...pennie, item: story('c') }], 'philadelphia');
  expect(await ids()).toEqual(['a']);
});

it('keeps every change when several happen at once', async () => {
  await Promise.all([deadlineService.add([pennie], 'philadelphia'), deadlineService.add([rebate], 'philadelphia')]);
  expect(await ids()).toEqual(['b', 'a']);
});

it('drops a deadline once it passes', async () => {
  await deadlineService.add([pennie, rebate], 'philadelphia');
  jest.setSystemTime(new Date(2026, 11, 13, 12));
  expect(await ids()).toEqual(['a']);
});

it('sets and cancels a reminder', async () => {
  schedule.mockResolvedValue({ id: 'r1' });
  await deadlineService.add([pennie], 'philadelphia');
  expect(await deadlineService.toggleReminder('a')).toBe('on');
  expect(schedule).toHaveBeenCalledWith('Due tomorrow', pennie.deadline.action, new Date(2026, 11, 14, 9));
  expect(await deadlineService.toggleReminder('a')).toBe('off');
  expect(cancel).toHaveBeenCalledWith('r1');
});

it('reports refused permission', async () => {
  schedule.mockResolvedValue('permission-denied');
  await deadlineService.add([pennie], 'philadelphia');
  expect(await deadlineService.toggleReminder('a')).toBe('permission-denied');
});

it('hides a dismissed deadline for good and cancels its reminder', async () => {
  schedule.mockResolvedValue({ id: 'r1' });
  await deadlineService.add([pennie], 'philadelphia');
  await deadlineService.toggleReminder('a');
  await deadlineService.dismiss('a');
  await deadlineService.add([pennie], 'philadelphia');
  expect(await ids()).toEqual([]);
  expect(cancel).toHaveBeenCalledWith('r1');
});
