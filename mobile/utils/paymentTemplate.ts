export function paymentMessage(
  template: string | undefined,
  values: { client: string; date: string; time: string; amount: string; coach: string }
) {
  // Unknown or omitted placeholders are left blank rather than being shown literally to clients.
  const source = template?.trim() ||
    'Hi {{client}}, this is a reminder for your PT session on {{date}} at {{time}}. Amount due: {{amount}}. {{coach}}';
  return source.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key as keyof typeof values] ?? '');
}
