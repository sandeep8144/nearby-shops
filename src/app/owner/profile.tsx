import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DownloadApkCard } from "@/components/DownloadApkCard";
import { LoginSecurityCard } from "@/components/LoginSecurityCard";
import { SafeBoundary } from "@/components/SafeBoundary";
import {
  Banner,
  Btn,
  CategoryBadge,
  Tap,
  TextField,
  Thumb,
  type,
} from "@/components/kit";
import { LanguageSheet } from "@/components/LanguageSheet";
import { VoiceButton } from "@/components/VoiceButton";
import { ShopMap } from "@/components/ShopMap";
import { haptic, type IconName } from "@/components/ui";
import { langInfo } from "@/i18n/languages";
import { useMyShop, useUpdateShop } from "@/lib/api/hooks";
import { uploadImage } from "@/lib/api/owner";
import type { ShopPatch } from "@/lib/api/types";
import { errorKey, useAuth } from "@/lib/auth";
import { addressFor, detectLocation } from "@/lib/location";
import { useApp } from "@/lib/store";
import { OwnerHeader } from "@/components/owner/OwnerHeader";
import { pickImage, PhotoSourceSheet } from "@/components/PhotoSourceSheet";
import { Backdrop } from "@/components/Backdrop";
import { colors, themed } from "@/lib/theme";
import { categoryLabel } from "@/lib/categories";
import { hoursText } from "@/lib/timing";

type EditKey = "name" | "owner_name" | "mobile" | "address";

export default function ShopSettings() {
  const { t, lang } = useApp();
  const { user, signOut, customer } = useAuth();
  const router = useRouter();
  const shop = useMyShop().data!;
  const update = useUpdateShop();
  const [editing, setEditing] = useState<EditKey | null>(null);
  const [langSheet, setLangSheet] = useState(false);
  const [busy, setBusy] = useState<"photo" | "ownerPhoto" | "location" | null>(
    null,
  );
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  /** Pin moved on the map but not saved yet. */
  const [draft, setDraft] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const patch = async (p: ShopPatch) => {
    try {
      await update.mutateAsync({ id: shop.id, patch: p });
      return true;
    } catch {
      setNotice({ tone: "error", text: t("somethingWrong") });
      return false;
    }
  };

  /** Which photo the Camera / Gallery sheet is choosing for. */
  const [photoFor, setPhotoFor] = useState<"shop" | "owner" | null>(null);

  const changePhoto = async (
    which: "shop" | "owner",
    from: "camera" | "gallery",
  ) => {
    setNotice(null);
    const r = await pickImage(from, which === "shop" ? [4, 3] : [1, 1]);
    if (!r) return;
    if ("error" in r) return setNotice({ tone: "error", text: t(r.error) });
    setBusy(which === "shop" ? "photo" : "ownerPhoto");
    try {
      const up = await uploadImage(r.uri, which);
      // the server removes the old photo
      const ok = await patch(
        which === "shop"
          ? { photo_path: up.path }
          : { owner_photo_path: up.path },
      );
      if (ok) {
        haptic("success");
        setNotice({ tone: "success", text: t("photoSaved") });
      }
    } catch (e) {
      setNotice({ tone: "error", text: t(errorKey(e)) });
    } finally {
      setBusy(null);
    }
  };

  const saveDraft = async () => {
    if (!draft) return;
    setBusy("location");
    setNotice(null);
    try {
      const address = await addressFor(draft).catch(() => "");
      const ok = await patch({
        latitude: draft.latitude,
        longitude: draft.longitude,
        ...(address ? { address } : {}),
      });
      if (ok) {
        haptic("success");
        setDraft(null);
        setNotice({ tone: "success", text: t("locationUpdated") });
      }
    } finally {
      setBusy(null);
    }
  };

  const relocate = async () => {
    setDraft(null);
    setBusy("location");
    setNotice(null);
    try {
      const r = await detectLocation();
      if (!r) return setNotice({ tone: "error", text: t("locationDenied") });
      const ok = await patch({
        latitude: r.loc.latitude,
        longitude: r.loc.longitude,
        ...(r.address ? { address: r.address } : {}),
      });
      if (ok) {
        haptic("success");
        setNotice({ tone: "success", text: t("locationUpdated") });
      }
    } catch {
      setNotice({ tone: "error", text: t("somethingWrong") });
    } finally {
      setBusy(null);
    }
  };

  const rows: { key: EditKey; icon: IconName; label: string; value: string }[] =
    [
      {
        key: "name",
        icon: "storefront-outline",
        label: t("shopName"),
        value: shop.name,
      },
      {
        key: "owner_name",
        icon: "person-outline",
        label: t("ownerName"),
        value: shop.owner_name,
      },
      {
        key: "mobile",
        icon: "call-outline",
        label: t("mobile"),
        value: `+91 ${shop.mobile}`,
      },
      {
        key: "address",
        icon: "location-outline",
        label: t("address"),
        value: shop.address,
      },
    ];

  return (
    <View style={{ flex: 1, backgroundColor: "#EEF8EB" }}>
      <Backdrop variant="paper" count={18} glows={false} />
      <StatusBar style="light" />
      <OwnerHeader title={t("shopSettings")} subtitle={shop.name} />
      <ScrollView
        contentContainerStyle={{
          paddingTop: 18,
          paddingHorizontal: 18,
          paddingBottom: 40,
          gap: 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Shop photo: big and fully tappable, required so customers recognise the shop */}
        <Animated.View entering={FadeInDown.duration(300)} style={s.card}>
          <Tap
            onPress={() => setPhotoFor("shop")}
            style={s.shopPhoto}
            accessibilityLabel={t("shopPhoto")}
          >
            {shop.photo_url ? (
              <Thumb
                uri={shop.photo_url}
                size="100%"
                radius={0}
                style={{ aspectRatio: 16 / 9 }}
              />
            ) : (
              <View style={s.shopPhotoEmpty}>
                <Ionicons name="camera" size={40} color="#B45309" />
                <Text style={s.shopPhotoEmptyTitle}>{t("addShopPhoto")}</Text>
                <Text style={s.shopPhotoEmptySub}>
                  {t("shopPhotoRequired")}
                </Text>
              </View>
            )}
            <View style={s.photoBtn}>
              {busy === "photo" ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="camera" size={16} color="#fff" />
              )}
              <Text style={s.photoBtnText}>
                {busy === "photo"
                  ? t("uploadingPhoto")
                  : shop.photo_url
                    ? t("changePhoto")
                    : t("addShopPhoto")}
              </Text>
            </View>
          </Tap>
          <View style={s.identity}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={type.title} numberOfLines={2}>
                {shop.name}
              </Text>
              <View style={s.inline}>
                <CategoryBadge category={shop.category} size={24} />
                <Text style={type.small}>{categoryLabel(shop.category, t, lang, shop.category_request)}</Text>
              </View>
            </View>
            <View
              style={[
                s.pill,
                {
                  backgroundColor: shop.is_open
                    ? colors.openSoft
                    : colors.closedSoft,
                },
              ]}
            >
              <View
                style={[
                  s.dot,
                  {
                    backgroundColor: shop.is_open ? colors.open : colors.closed,
                  },
                ]}
              />
              <Text
                style={[
                  s.pillText,
                  { color: shop.is_open ? "#15803D" : "#B91C1C" },
                ]}
              >
                {shop.is_open ? t("open") : t("closed")}
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Owner's own photo: customers see it on the shop page, next to the shop photo */}
        <Animated.View entering={FadeInDown.delay(60).duration(300)}>
          <Tap
            onPress={() => setPhotoFor("owner")}
            style={[s.card, s.ownerCard]}
            accessibilityLabel={t("ownerPhoto")}
          >
            <View style={s.avatar}>
              {shop.owner_photo_url ? (
                <Thumb uri={shop.owner_photo_url} size={72} radius={36} />
              ) : (
                <View style={s.ownerEmpty}>
                  <Ionicons name="person" size={34} color="#0B7A3B" />
                </View>
              )}
              <View style={s.avatarBadge}>
                {busy === "ownerPhoto" ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="camera" size={14} color="#fff" />
                )}
              </View>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.ownerLabel}>{t("ownerPhoto")}</Text>
              <Text style={s.ownerName} numberOfLines={1}>
                {shop.owner_name}
              </Text>
              <Text style={type.small}>
                {busy === "ownerPhoto"
                  ? t("uploadingPhoto")
                  : shop.owner_photo_url
                    ? t("changePhoto")
                    : t("tapToAddPhoto")}
              </Text>
            </View>
            <Ionicons name="camera-outline" size={22} color="#0B7A3B" />
          </Tap>
        </Animated.View>

        {notice && (
          <Animated.View entering={FadeIn}>
            <Banner tone={notice.tone} text={notice.text} />
          </Animated.View>
        )}

        {/* Details */}
        <Animated.View
          entering={FadeInDown.delay(60).duration(300)}
          style={{ gap: 8 }}
        >
          <Text style={type.overline}>{t("details")}</Text>
          <View style={s.card}>
            {rows.map((r, i) => (
              <Tap
                key={r.key}
                onPress={() => setEditing(r.key)}
                style={[s.row, i > 0 && s.rowLine]}
                haptics={false}
              >
                <Ionicons name={r.icon} size={20} color={colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={type.small}>{r.label}</Text>
                  <Text style={s.value} numberOfLines={2}>
                    {r.value || "—"}
                  </Text>
                </View>
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={colors.faint}
                />
              </Tap>
            ))}
          </View>
        </Animated.View>

        {/* Location */}
        <Animated.View
          entering={FadeInDown.delay(120).duration(300)}
          style={{ gap: 8 }}
        >
          <Text style={type.overline}>{t("stepLocation")}</Text>
          <View style={s.card}>
            <View style={s.map}>
              <ShopMap
                center={{ latitude: shop.latitude, longitude: shop.longitude }}
                pin={
                  draft ?? {
                    latitude: shop.latitude,
                    longitude: shop.longitude,
                  }
                }
                onPinChange={setDraft}
                zoomDelta={0.006}
              />
            </View>
            <View style={{ padding: 12, gap: 10 }}>
              <Text style={type.small}>{t("mapHint")}</Text>
              {draft ? (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Btn
                    title={t("cancel")}
                    variant="outline"
                    size="md"
                    onPress={() => setDraft(null)}
                    style={{ flex: 0.6 }}
                  />
                  <Btn
                    title={t("saveLocation")}
                    icon="checkmark"
                    size="md"
                    onPress={saveDraft}
                    loading={busy === "location"}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : (
                <Btn
                  title={t("updateLocation")}
                  icon="locate-outline"
                  variant="secondary"
                  size="md"
                  onPress={relocate}
                  loading={busy === "location"}
                />
              )}
            </View>
          </View>
        </Animated.View>

        {/* Delivery & payments */}
        <Tap
          onPress={() => router.push("/delivery-settings")}
          style={s.deliveryCard}
        >
          <Text style={{ fontSize: 30 }}>🛵</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.deliveryTitle}>{t("deliverySettings")}</Text>
            <Text style={s.deliverySub} numberOfLines={2}>
              {shop.delivery_enabled
                ? `${t("homeDelivery")} ✓`
                : t("deliverySettingsSub")}
              {shop.payout_method === "bank" && shop.bank_account_masked
                ? ` · 🔒 A/c ${shop.bank_account_masked}`
                : shop.upi_id
                  ? ` · 🔒 UPI ${shop.upi_id}`
                  : ""}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#fff" />
        </Tap>

        {/* Timings & urgent service */}
        <Tap onPress={() => router.push("/shop-hours")} style={[s.deliveryCard, { backgroundColor: "#0E7C66" }]}>
          <Text style={{ fontSize: 30 }}>⏰</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.deliveryTitle}>{t("timingsTitle")}</Text>
            <Text style={s.deliverySub} numberOfLines={2}>
              {shop.hours?.length ? `${shop.hours_auto ? "⚡ " : ""}${hoursText(shop.hours)}` : t("timingsSub")}
              {shop.express?.length ? ` · ${t("urgentCount", { n: shop.express.length })}` : ""}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#fff" />
        </Tap>

        <SafeBoundary>
          <LoginSecurityCard role="owner" />
        </SafeBoundary>

        {/* Account */}
        <Animated.View
          entering={FadeInDown.delay(180).duration(300)}
          style={{ gap: 8 }}
        >
          <Text style={type.overline}>{t("account")}</Text>
          <View style={s.card}>
            <View style={s.row}>
              <Ionicons name="mail-outline" size={20} color={colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={type.small}>{t("email")}</Text>
                <Text style={s.value}>{user?.email}</Text>
              </View>
            </View>
            <Tap
              onPress={() => router.push(customer ? "/customer" : "/login")}
              style={[s.row, s.rowLine]}
              haptics={false}
            >
              <Ionicons
                name="bag-handle-outline"
                size={20}
                color={colors.muted}
              />
              <Text style={[s.value, { flex: 1, marginTop: 0 }]}>
                {t("startShopping")}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Tap>
            <Tap
              onPress={() => setLangSheet(true)}
              style={[s.row, s.rowLine]}
              haptics={false}
            >
              <Ionicons name="globe-outline" size={20} color={colors.muted} />
              <View style={{ flex: 1 }}>
                <Text style={type.small}>{t("language")}</Text>
                <Text style={s.value}>{langInfo(lang).native}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Tap>
            <Tap
              onPress={() => router.push("/appearance")}
              style={[s.row, s.rowLine]}
              haptics={false}
            >
              <Ionicons
                name="color-palette-outline"
                size={20}
                color={colors.muted}
              />
              <View style={{ flex: 1 }}>
                <Text style={type.small}>{t("appearance")}</Text>
                <Text style={s.value}>{t("appearanceSub")}</Text>
              </View>
              <View style={{ flexDirection: "row" }}>
                {[colors.brand, colors.brandLine, colors.bg].map((c, i) => (
                  <View
                    key={i}
                    style={[
                      s.swatch,
                      { backgroundColor: c, marginLeft: i ? -6 : 0 },
                    ]}
                  />
                ))}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Tap>
          </View>
        </Animated.View>

        <DownloadApkCard />

        <Btn
          title={t("logout")}
          icon="log-out-outline"
          variant="danger"
          onPress={async () => {
            await signOut();
            router.replace("/");
          }}
        />
      </ScrollView>
      <PhotoSourceSheet
        visible={photoFor !== null}
        title={photoFor === "owner" ? t("ownerPhoto") : t("shopPhoto")}
        onClose={() => setPhotoFor(null)}
        onPick={(from) => photoFor && changePhoto(photoFor, from)}
      />

      <EditSheet
        field={editing}
        initial={
          editing ? (editing === "mobile" ? shop.mobile : shop[editing]) : ""
        }
        label={rows.find((r) => r.key === editing)?.label ?? ""}
        onClose={() => setEditing(null)}
        onSave={async (v) => {
          if (await patch({ [editing!]: v } as ShopPatch)) setEditing(null);
        }}
        saving={update.isPending}
      />
      <LanguageSheet
        visible={langSheet}
        onClose={() => setLangSheet(false)}
        accent={colors.brand}
      />
    </View>
  );
}

function EditSheet({
  field,
  initial,
  label,
  onClose,
  onSave,
  saving,
}: {
  field: EditKey | null;
  initial: string;
  label: string;
  onClose: () => void;
  onSave: (v: string) => void;
  saving: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useApp();
  const [value, setValue] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [lastField, setLastField] = useState<EditKey | null>(null);
  if (field !== lastField) {
    setLastField(field);
    setValue(initial);
    setErr(null);
  }
  if (!field) return null;

  const submit = () => {
    const v = value.trim();
    if (field === "mobile" && !/^\d{10}$/.test(v))
      return setErr(t("invalidMobile"));
    if ((field === "name" && v.length < 2) || !v) return setErr(t("required"));
    onSave(v);
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={s.handle} />
          <Text style={type.title}>{label}</Text>
          <TextField
            value={value}
            onChangeText={(v) =>
              setValue(
                field === "mobile" ? v.replace(/\D/g, "").slice(0, 10) : v,
              )
            }
            prefix={field === "mobile" ? "+91" : undefined}
            keyboardType={field === "mobile" ? "phone-pad" : "default"}
            multiline={field === "address"}
            autoFocus
            error={err}
            right={
              field === "mobile" ? undefined : (
                <VoiceButton size={32} onText={setValue} />
              )
            }
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Btn
              title={t("cancel")}
              variant="outline"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <Btn
              title={t("save")}
              onPress={submit}
              loading={saving}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: 22,
      overflow: "hidden",
      shadowColor: "#0B5D2E",
      shadowOpacity: 0.1,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    identity: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 16,
    },
    shopPhoto: { backgroundColor: "#FFF4CF" },
    shopPhotoEmpty: {
      aspectRatio: 16 / 9,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      borderBottomWidth: 2,
      borderStyle: "dashed",
      borderColor: "#F59E0B",
      padding: 16,
    },
    shopPhotoEmptyTitle: { fontSize: 18, fontWeight: "900", color: "#92400E" },
    shopPhotoEmptySub: {
      fontSize: 13,
      fontWeight: "700",
      color: "#B45309",
      textAlign: "center",
    },
    photoBtn: {
      position: "absolute",
      right: 12,
      bottom: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: "rgba(11,122,59,0.95)",
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    photoBtnText: { color: "#fff", fontSize: 13, fontWeight: "900" },
    ownerCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      padding: 16,
      marginTop: -6,
    },
    ownerEmpty: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: "#DFF6CF",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: "#0B7A3B",
    },
    ownerLabel: {
      fontSize: 12,
      fontWeight: "900",
      color: "#0B7A3B",
      letterSpacing: 0.6,
      textTransform: "uppercase",
    },
    ownerName: { fontSize: 18, fontWeight: "900", color: colors.ink },
    avatar: { position: "relative" },
    avatarBadge: {
      position: "absolute",
      right: -4,
      bottom: -4,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.brand,
      borderWidth: 2,
      borderColor: "#fff",
      alignItems: "center",
      justifyContent: "center",
    },
    inline: { flexDirection: "row", alignItems: "center", gap: 8 },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    pillText: { fontSize: 12, fontWeight: "700" },
    dot: { width: 7, height: 7, borderRadius: 4 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: colors.card,
    },
    rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
    value: { fontSize: 15, fontWeight: "600", color: colors.ink, marginTop: 2 },
    swatch: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: "#fff",
    },
    map: { height: 240, backgroundColor: colors.chip, overflow: "hidden" },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: "rgba(15,23,42,0.4)",
    },
    sheet: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.bg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      gap: 16,
    },
    handle: {
      alignSelf: "center",
      width: 40,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.line,
    },
    deliveryCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 16,
      borderRadius: 20,
      backgroundColor: "#E08A00",
    },
    deliveryTitle: { fontSize: 17, fontWeight: "900", color: "#fff" },
    deliverySub: {
      fontSize: 12.5,
      fontWeight: "700",
      color: "rgba(255,255,255,0.92)",
    },
  }),
);
