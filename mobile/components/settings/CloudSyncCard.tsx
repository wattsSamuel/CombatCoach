import { useState } from "react";
import { Alert, Text } from "react-native";
import { useCloudSync } from "../../contexts/cloudSyncState";
import { useAppTheme } from "../../contexts/ThemeContext";
import { useTimer } from "../../contexts/TimerContext";
import type { SyncValue } from "../../utils/cloudSyncEngine";
import { Button, Card, Field, Label } from "../CoachUI";
import { getCloudClient } from "../../services/supabase";
import { disconnectCloudOwner } from "../../repositories/cloudSyncRepository";
import { testSupabasePublicConnection } from "../../services/supabaseConfig";

function display(value: SyncValue) {
  return value === null ? "Deleted" : JSON.stringify(JSON.parse(value), null, 2);
}

export default function CloudSyncCard() {
  const cloud = useCloudSync();
  const { colors } = useAppTheme();
  const { running: timerRunning } = useTimer();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [configMessage, setConfigMessage] = useState("");
  if (!cloud) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const confirmConnect = () => Alert.alert(
    "Connect this device?",
    "Your coaching records will sync to this account. Photos and videos stay on this device. Existing differences will be shown for review. Save your settings and keep a backup before connecting.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Connect", onPress: () => void run(cloud.connect) },
    ]
  );
  const confirmSync = () => Alert.alert(
    "Sync now?",
    "Save any changes to these settings first. Sync can refresh your coaching profile on this device.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Sync", onPress: () => void run(cloud.syncNow) },
    ]
  );
  const confirmResolution = (action: () => Promise<void>) => Alert.alert(
    "Resolve this conflict?",
    "Save any changes to these settings first. The selected version will replace the other version of this record.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Continue", onPress: () => void run(action) },
    ]
  );
  const confirmCloudDeletion = () => Alert.alert(
    "Delete all cloud data?",
    "This permanently deletes synced coaching records and disconnects this device from cloud sync. Local records remain on this device.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete cloud data",
        style: "destructive",
        onPress: () => void run(async () => {
          const client = await getCloudClient();
          const response = await client.rpc("delete_coach_cloud_data");
          if (response.error) throw response.error;
          await disconnectCloudOwner();
          await cloud.signOut();
        }),
      },
    ]
  );

  return (
    <Card>
      <Label>Cloud sync</Label>
      <Label>
        Sync coaching records between your devices. Photos, videos and device preferences stay on this device.
        Automatic sync runs when you return to Home. An internet connection is required.
      </Label>
      <Button
        title="Test Supabase connection"
        secondary
        disabled={busy}
        onPress={() => {
          setConfigMessage("");
          void testSupabasePublicConnection()
            .then(summary => setConfigMessage(
              `Connected to ${summary.projectRef} using a ${summary.keyType} client key.`
            ))
            .catch(cause => setConfigMessage(String(cause)));
        }}
      />
      {configMessage !== "" && <Label>{configMessage}</Label>}
      {timerRunning && <Label>Sync is paused while the timer is running.</Label>}
      <Label>
        Status: {cloud.syncing
          ? "Syncing"
          : cloud.conflicts.length > 0
            ? `${cloud.conflicts.length} conflict${cloud.conflicts.length === 1 ? "" : "s"} need review`
            : cloud.error
              ? "Needs attention"
              : cloud.connected
                ? "Connected"
                : "Not connected"}
      </Label>
      {!cloud.email ? (
        <>
          <Field label="Email address" value={email} onChange={setEmail} />
          <Button
            title="Email me a sign-in link"
            disabled={!cloud.ready || busy}
            onPress={() => void run(() => cloud.sendLink(email))}
          />
        </>
      ) : (
        <>
          <Label>Signed in as {cloud.email}</Label>
          {!cloud.connected ? (
            <Button title="Connect this device" disabled={busy || timerRunning} onPress={confirmConnect} />
          ) : (
            <Button
              title={cloud.error ? "Retry sync" : "Sync now"}
              disabled={busy || cloud.syncing || timerRunning}
              onPress={confirmSync}
            />
          )}
          <Button title="Sign out" secondary disabled={busy || cloud.syncing} onPress={() => void run(cloud.signOut)} />
          {cloud.connected && (
            <Button title="Delete synced cloud data" secondary disabled={busy || cloud.syncing} onPress={confirmCloudDeletion} />
          )}
        </>
      )}
      {cloud.message !== "" && <Label>{cloud.message}</Label>}
      {cloud.error !== "" && <Label>{cloud.error}</Label>}
      {error !== "" && <Label>{error}</Label>}
      {cloud.conflicts.map(conflict => (
        <Card key={`${conflict.key.collection}:${conflict.key.id}`}>
          <Label>Conflict: {conflict.key.collection} · {conflict.key.id}</Label>
          <Label>This device</Label>
          <Text selectable style={{ color: colors.text }}>{display(conflict.local)}</Text>
          <Label>Cloud</Label>
          <Text selectable style={{ color: colors.text }}>{display(conflict.remote.value)}</Text>
          <Button title="Keep this device's version" disabled={busy || timerRunning} onPress={() => confirmResolution(() => cloud.resolve(conflict, "local"))} />
          <Button title="Keep the cloud version" secondary disabled={busy || timerRunning} onPress={() => confirmResolution(() => cloud.resolve(conflict, "remote"))} />
        </Card>
      ))}
    </Card>
  );
}
