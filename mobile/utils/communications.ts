import * as Linking from "expo-linking";
import { Share } from "react-native";
import { Entry, Fields, list, save } from "../repositories/records";

export type CommunicationChannel = "whatsapp" | "sms" | "email" | "share";

export function phoneForStudent(student: Entry) {
  return student.fields.phone?.replace(/[^\d+]/g, "") ?? "";
}

export function emailForStudent(student: Entry) {
  return student.fields.email?.trim() ?? "";
}

export function templateMessage(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (message, [key, value]) => message.replaceAll(`{{${key}}}`, value),
    template
  );
}

export async function sendCommunication(
  student: Entry,
  channel: CommunicationChannel,
  subject: string,
  message: string
) {
  const phone = phoneForStudent(student);
  const email = emailForStudent(student);
  let url: string;
  if (channel === "whatsapp") {
    if (!phone) throw new Error("Add a phone number before sending WhatsApp messages.");
    url = `whatsapp://send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(message)}`;
  } else if (channel === "sms") {
    if (!phone) throw new Error("Add a phone number before sending SMS messages.");
    url = `sms:${encodeURIComponent(phone)}?body=${encodeURIComponent(message)}`;
  } else if (channel === "email") {
    if (!email) throw new Error("Add an email address before sending email messages.");
    url = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  } else {
    await Share.share({ title: subject, message });
    return;
  }
  if (!(await Linking.canOpenURL(url))) {
    throw new Error(`No app is available to open this ${channel} message.`);
  }
  await Linking.openURL(url);
}

export async function recordCommunication(
  student: Pick<Entry, "id" | "fields">,
  fields: Pick<Fields, "subject" | "message" | "channel" | "purpose">
) {
  await save("communications", {
    studentId: student.id,
    studentName: student.fields.name ?? "",
    ...fields,
    sentAt: new Date().toISOString(),
    status: "Opened",
  });
}

export async function studentCommunications(studentId: string) {
  return (await list("communications")).filter(entry => entry.fields.studentId === studentId);
}
