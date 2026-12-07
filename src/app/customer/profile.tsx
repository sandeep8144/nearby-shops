import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Backdrop, Pulse } from "@/components/Backdrop";
import { DownloadApkCard } from "@/components/DownloadApkCard";
import { LoginSecurityCard } from "@/components/LoginSecurityCard";
import { SafeBoundary } from "@/components/SafeBoundary";
import { Banner, Btn, Tap, TextField, type } from "@/components/kit";
import { pickImage, PhotoSourceSheet } from "@/components/PhotoSourceSheet";
import { LanguageSheet } from "@/components/LanguageSheet";
import type { IconName } from "@/components/ui";
import { langInfo } from "@/i18n/languages";
import { useMyOrders } from "@/lib/api/hooks";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";
import { useApp } from "@/lib/store";
import { colors, themed, skinFor } from "@/lib/theme";

export default function CustomerProfile() {
  const { t, lang } = useApp();
  const {
    customer,
    updateCustomer,
    setCustomerPhoto,
    customerSignOut,
    session,
  } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const orders = useMyOrders().data ?? [];
  const [langSheet, setLangSheet] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(customer?.name ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [msg, setMsg] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const [photoSheet, setPhotoSheet] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const pickPhoto = async (from: "camera" | "gallery") => {
    setPhotoMsg(null);
    const r = await pickImage(from, [1, 1]);
    if (!r) return;
    if ("error" in r) return setPhotoMsg({ tone: "error", text: t(r.error) });
    setPhotoBusy(true);
    const err = await setCustomerPhoto(r.uri);
    setPhotoBusy(false);
    setPhotoMsg(
      err
        ? { tone: "error", text: t(err) }
        : { tone: "success", text: t("photoSaved") },
    );
  };

  if (!customer) return null;
  const initials = customer.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const completed = orders.filter((o) => o.status === "completed");
  const spent = completed.reduce((sum, o) => sum + o.total, 0);
  const reviews = orders.filter((o) => o.my_rating).length;

  const save = async () => {
    if (!name.trim()) return setMsg({ tone: "error", text: t("required") });
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()))
      return setMsg({ tone: "error", text: t("invalidEmail") });
    setBusy(true);
    const err = await updateCustomer(name, email);
    setBusy(false);
    if (err) return setMsg({ tone: "error", text: t(err) });
    setEditing(false);
    setMsg(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: skinFor("customer").top[0] }}>
      <Backdrop variant="yellow" count={14} />
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[s.hero, { paddingTop: insets.top + 20 }]}>
          <Ionicons
            name="bag-handle"
            size={200}
            color="rgba(120,70,0,0.08)"
            style={s.watermark}
          />
          <Animated.View entering={ZoomIn.duration(350)}>
            <Tap
              onPress={() => setPhotoSheet(true)}
              accessibilityLabel={t("yourPhoto")}
            >
              <Pulse scale={1.05} duration={1400}>
                <View style={s.avatar}>
                  {customer.photo_url ? (
                    <Image
                      source={{ uri: customer.photo_url }}
                      style={s.avatarPhoto}
                      contentFit="cover"
                      transition={200}
                    />
                  ) : (
                    <Text style={s.avatarText}>{initials}</Text>
                  )}
                </View>
              </Pulse>
              <View style={s.camBadge}>
                {photoBusy ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="camera" size={15} color="#fff" />
                )}
              </View>
            </Tap>
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(100)} style={s.name}>
            {customer.name}
          </Animated.Text>
          <Text style={s.contact}>
            +91 {customer.mobile}
            {customer.email ? ` · ${customer.email}` : ""}
          </Text>
        </View>

        <View style={s.body}>
          {photoMsg && <Banner tone={photoMsg.tone} text={photoMsg.text} />}
          <Animated.View
            entering={FadeInDown.delay(80).duration(350)}
            style={s.stats}
          >
            <Stat
              icon="receipt-outline"
              value={String(orders.length)}
              label={t("ordersPlaced")}
            />
            <Stat
              icon="wallet-outline"
              value={money(spent)}
              label={t("moneySpent")}
            />
            <Stat
              icon="star-outline"
              value={String(reviews)}
              label={t("reviewsGiven")}
            />
          </Animated.View>

          {editing ? (
            <Animated.View
              entering={FadeIn.duration(200)}
              style={[s.card, { padding: 16, gap: 14 }]}
            >
              <Text style={type.heading}>{t("customerDetails")}</Text>
              <TextField
                label={t("yourName")}
                icon="person-outline"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
              <TextField
                label={t("emailOptional")}
                icon="mail-outline"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              {msg && <Banner tone={msg.tone} text={msg.text} />}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Btn
                  title={t("cancel")}
                  variant="outline"
                  style={{ flex: 1 }}
                  onPress={() => setEditing(false)}
                />
                <Btn
                  title={t("save")}
                  style={{ flex: 1 }}
                  loading={busy}
                  onPress={save}
                />
              </View>
            </Animated.View>
          ) : null}

          <Animated.View
            entering={FadeInDown.delay(140).duration(350)}
            style={s.card}
          >
            {!editing && (
              <Row
                icon="create-outline"
                label={t("customerDetails")}
                value={t("edit")}
                onPress={() => setEditing(true)}
              />
            )}
            <Row
              icon="bag-handle-outline"
              label={t("myOrders")}
              value={String(orders.length)}
              onPress={() => router.navigate("/customer/orders")}
              line={!editing}
            />
            <Row
              icon="globe-outline"
              label={t("language")}
              value={langInfo(lang).native}
              onPress={() => setLangSheet(true)}
              line
            />
            <Row
              icon="color-palette-outline"
              label={t("appearance")}
              value={t("themeColour")}
              onPress={() => router.push("/appearance")}
              line
            />
            {session ? (
              <Row
                icon="storefront-outline"
                label={t("switchToShop")}
                onPress={() => router.replace("/owner")}
                line
              />
            ) : (
              <Row
                icon="storefront-outline"
                label={t("ownShop")}
                onPress={() => router.push("/owner-register")}
                line
              />
            )}
          </Animated.View>

          <SafeBoundary>
            <LoginSecurityCard role="customer" />
          </SafeBoundary>

          <Animated.View
            entering={FadeInDown.delay(200).duration(350)}
            style={s.secure}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={colors.brandDark}
            />
            <Text style={s.secureText}>{t("accountSecurity")}</Text>
          </Animated.View>

          <DownloadApkCard />

          <Btn
            title={t("logout")}
            icon="log-out-outline"
            variant="danger"
            onPress={async () => {
              await customerSignOut();
              router.replace("/");
            }}
          />
        </View>
      </ScrollView>
      <PhotoSourceSheet
        visible={photoSheet}
        title={t("yourPhoto")}
        onClose={() => setPhotoSheet(false)}
        onPick={pickPhoto}
      />
      <LanguageSheet
        visible={langSheet}
        onClose={() => setLangSheet(false)}
        accent={colors.brand}
      />
    </View>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: IconName;
  value: string;
  label: string;
}) {
  return (
    <View style={s.stat}>
      <Ionicons name={icon} size={20} color="#C2410C" />
      <Text style={s.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={s.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function Row({
  icon,
  label,
  value,
  onPress,
  line,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress: () => void;
  line?: boolean;
}) {
  return (
    <Tap onPress={onPress} style={[s.row, line && s.rowLine]} haptics={false}>
      <View style={s.rowIcon}>
        <Ionicons name={icon} size={19} color="#C2410C" />
      </View>
      <Text style={s.rowLabel}>{label}</Text>
      {value ? <Text style={type.small}>{value}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color={colors.faint} />
    </Tap>
  );
}

const s = themed(() =>
  StyleSheet.create({
    hero: {
      alignItems: "center",
      paddingBottom: 50,
      overflow: "hidden",
      gap: 6,
    },
    watermark: { position: "absolute", right: -40, bottom: -50 },
    avatar: {
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: "#fff",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 4,
      borderColor: "#FFE14D",
      overflow: "hidden",
      shadowColor: "#3D2600",
      shadowOpacity: 0.25,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 5 },
      elevation: 6,
    },
    avatarText: { fontSize: 34, fontWeight: "900", color: "#C2410C" },
    avatarPhoto: { width: "100%", height: "100%", borderRadius: 44 },
    camBadge: {
      position: "absolute",
      right: -2,
      bottom: 2,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: "#0B7A3B",
      borderWidth: 3,
      borderColor: "#FFFFFF",
      alignItems: "center",
      justifyContent: "center",
    },
    name: {
      color: "#fff",
      fontSize: 30,
      fontWeight: "900",
      marginTop: 8,
      letterSpacing: -0.5,
      textShadowColor: "#3D2600",
      textShadowOffset: { width: 2, height: 3 },
      textShadowRadius: 0.5,
    },
    contact: { color: "#3D2600", fontSize: 14, fontWeight: "700" },
    body: { paddingHorizontal: 18, marginTop: -34, gap: 16 },
    stats: { flexDirection: "row", gap: 10 },
    stat: {
      flex: 1,
      backgroundColor: "#FFF4CF",
      borderRadius: 18,
      padding: 12,
      gap: 2,
      shadowColor: "#3D2600",
      shadowOpacity: 0.12,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 3,
    },
    statValue: {
      fontSize: 20,
      fontWeight: "900",
      color: "#1A1A1A",
      marginTop: 4,
    },
    statLabel: { fontSize: 12, color: colors.muted, fontWeight: "600" },
    card: {
      backgroundColor: colors.card,
      borderRadius: 20,
      overflow: "hidden",
      shadowColor: "#3D2600",
      shadowOpacity: 0.12,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 14,
      backgroundColor: colors.card,
    },
    rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
    rowIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: "#FFF0C2",
      alignItems: "center",
      justifyContent: "center",
    },
    rowLabel: { flex: 1, fontSize: 15.5, fontWeight: "800", color: colors.ink },
    secure: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: "rgba(255,255,255,0.7)",
      borderRadius: 14,
      padding: 12,
    },
    secureText: {
      flex: 1,
      fontSize: 13,
      color: colors.brandDark,
      fontWeight: "600",
    },
  }),
);
