import { useState } from "react";
import { Alert, Modal, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useVideoPlayer, VideoView } from "expo-video";

import { Button, Label } from "./CoachUI";
import { useAppTheme } from "../contexts/ThemeContext";
import { Attachment, parseAttachments, serialiseAttachments } from "../utils/attachments";
import { deleteAttachmentFiles, storeAttachment } from "../utils/attachmentFiles";

function VideoModal({ uri, onClose }: { uri: string; onClose: () => void }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.play();
  });
  return (
    <Modal animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#000", justifyContent: "center" }}>
        <VideoView player={player} style={{ flex: 1 }} nativeControls contentFit="contain" />
        <View style={{ padding: 16 }}>
          <Button title="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function Thumb({ item, onOpen, onRemove }: { item: Attachment; onOpen: () => void; onRemove?: () => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ width: 96, gap: 4 }}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${item.type === "video" ? "Play video" : "View photo"} ${item.name}`}
        onPress={onOpen}
        style={{ width: 96, height: 96, borderRadius: 8, overflow: "hidden", backgroundColor: colors.input, alignItems: "center", justifyContent: "center" }}
      >
        {item.type === "image" ? (
          <Image source={{ uri: item.uri }} style={{ width: 96, height: 96 }} contentFit="cover" />
        ) : (
          <Text style={{ color: colors.text, fontWeight: "bold" }}>▶ Video</Text>
        )}
      </TouchableOpacity>
      <Text numberOfLines={1} style={{ color: colors.secondaryText, fontSize: 12 }}>
        {item.name}
      </Text>
      {onRemove && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.name}`}
          onPress={onRemove}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: colors.accentText, fontWeight: "bold" }}>Remove</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function MediaAttachments({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange?: (value: string) => void;
}) {
  const [open, setOpen] = useState<Attachment>();
  const [message, setMessage] = useState("");
  const items = parseAttachments(value);
  if (!onChange && items.length === 0) return null;

  const add = async (source: "library" | "camera") => {
    setMessage("");
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setMessage("Permission was not granted. Allow access in your device settings.");
        return;
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images", "videos"],
        allowsMultipleSelection: source === "library",
        quality: 0.8,
      };
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const added: Attachment[] = [];
      for (const asset of result.assets) {
        const type = asset.type === "video" ? "video" : "image";
        added.push(await storeAttachment(asset.uri, type, asset.fileName ?? (type === "video" ? "Video" : "Photo")));
      }
      onChange?.(serialiseAttachments([...items, ...added]));
    } catch (cause) {
      setMessage(String(cause));
    }
  };

  const remove = (item: Attachment) =>
    Alert.alert("Remove attachment?", `${item.name} will be deleted from this device.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          onChange?.(serialiseAttachments(items.filter((entry) => entry.uri !== item.uri)));
          void deleteAttachmentFiles([item]);
        },
      },
    ]);

  return (
    <View style={{ gap: 8 }}>
      {onChange && (
        <>
          <Label>Photos and videos (stored on this device only)</Label>
          <Button title="Choose from library" secondary onPress={() => void add("library")} />
          <Button title="Take photo or video" secondary onPress={() => void add("camera")} />
          {message !== "" && <Label>{message}</Label>}
        </>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((item) => (
          <Thumb
            key={item.uri}
            item={item}
            onOpen={() => setOpen(item)}
            onRemove={onChange ? () => remove(item) : undefined}
          />
        ))}
      </View>
      {open?.type === "video" && <VideoModal uri={open.uri} onClose={() => setOpen(undefined)} />}
      {open?.type === "image" && (
        <Modal animationType="fade" onRequestClose={() => setOpen(undefined)}>
          <View style={{ flex: 1, backgroundColor: "#000", justifyContent: "center" }}>
            <Image source={{ uri: open.uri }} style={{ flex: 1 }} contentFit="contain" />
            <View style={{ padding: 16 }}>
              <Button title="Close" onPress={() => setOpen(undefined)} />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
