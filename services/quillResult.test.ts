import { parseQuillLink } from './quillResult';

describe('parseQuillLink', () => {
  it("reads Quill's hand-back link", () => {
    expect(parseQuillLink('lightbulb://quill?d=2026-12-16&t=Quill%20%2312%0A%F0%9F%9F%A9&s=5&b=9')).toEqual({ date: '2026-12-16', text: 'Quill #12\n🟩', streak: 5, best: 9 });
    expect(parseQuillLink('/quill?d=2026-12-16&t=x&s=1&b=1')?.text).toBe('x');
  });

  it('ignores other links and bad values', () => {
    expect(parseQuillLink('lightbulb://weather')).toBeNull();
    expect(parseQuillLink('lightbulb://quill?d=today&t=x')).toBeNull();
    expect(parseQuillLink('lightbulb://quill?d=2026-12-16&t=')).toBeNull();
    expect(parseQuillLink('lightbulb://quill?d=2026-12-16&t=x&s=-3&b=lots')).toMatchObject({ streak: 0, best: 0 });
  });
});
