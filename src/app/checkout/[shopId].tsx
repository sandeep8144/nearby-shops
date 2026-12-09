import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Backdrop } from "@/components/Backdrop";
import {
  Banner,
  Btn,
  Empty,
  IconBtn,
  Tap,
  TextField,
  Thumb,
  Toggle,
  type,
} from "@/components/kit";
import { pName } from "@/components/owner/ProductBits";
import { QtyStepper } from "@/components/shared";
import { haptic } from "@/components/ui";
import { DateTimeSheet } from "@/components/DateTimeSheet";
import {
  durationText,
  expressFee,
  expressWindow,
  pickupSlots,
  activeHours,
  nowMs,
  tierFor,
  whenText,
} from "@/lib/timing";
import { usePlaceOrder, usePublicShop } from "@/lib/api/hooks";
import type { ExpressOption, OrderRow } from "@/lib/api/types";
import { errorKey } from "@/lib/auth";
import {
  cartStep,
  formatBaseQty,
  lineSaved,
  lineTotal,
  money,
} from "@/lib/format";
import { distanceMeters, formatDistance, walkMinutes } from "@/lib/geo";
import { deliveryQuote } from "@/lib/delivery";
import { openDirections } from "@/lib/links";
import { useApp } from "@/lib/store";
import { colors, themed, skinFor } from "@/lib/theme";

export default function Checkout() {
  const { shopId } = useLocalSearchParams<{ shopId: string }>();
  const { t, lang, cart, setCartQty, clearCart, location, locationLabel } =
    useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const shop = usePublicShop(shopId).data;
  const place = usePlaceOrder();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<OrderRow | null>(null);
  const [mode, setMode] = useState<"pickup" | "delivery">("pickup");
  const [payment, setPayment] = useState<"cash" | "online">("cash");
  const [address, setAddress] = useState("");
  const [share, setShare] = useState(true);
  /** Urgent option picked (minutes), or null for normal time. */
  const [urgent, setUrgent] = useState<number | null>(null);
  /** Pickup time picked (ISO), or null for "as soon as it is ready". */
  const [pickupAt, setPickupAt] = useState<string | null>(null);
  /** Calendar for "pick up on this date at this time". */
  const [calOpen, setCalOpen] = useState(false);

  const lines = Object.values(cart[shopId] ?? {});
  const total = lines.reduce(
    (sum, l) => sum + lineTotal(l.product, l.baseQty),
    0,
  );
  const saved = lines.reduce(
    (sum, l) => sum + lineSaved(l.product, l.baseQty),
    0,
  );
  const meters = shop ? distanceMeters(location, shop) : 0;
  const quote = shop ? deliveryQuote(shop, meters) : null;
  const delivery = mode === "delivery" && !!quote?.available;
  const fee = delivery ? quote!.fee : 0;
  // Home delivery and urgent orders are paid online first; a normal pickup can be paid at the shop.
  // Ready time: the slowest item's "ready in", unless an urgent option is picked.
  const readyIn = Math.max(0, ...lines.map((l) => l.product.ready_in_min ?? 0));
  const urgentOpt = shop?.express?.find((o) => o.minutes === urgent) ?? null;
  const urgentFee = expressFee(urgentOpt, total);
  const needMin = urgentOpt ? urgentOpt.minutes : readyIn;
  const slots = pickupSlots(needMin, activeHours(shop), 6);
  const grand0 = total + fee + urgentFee;
  const payFirst = delivery || !!urgentOpt;
  const pay = payFirst ? "online" : payment;
  // Pay at the shop: the owner may add a small charge (fixed or % of the items).
  const cashFee = pay === "cash" ? expressFee(shop?.cash_fee, total) : 0;
  const cashFeeAny = expressFee(shop?.cash_fee, total);
  const grand = grand0 + cashFee;
  const express = shop?.express ?? [];
  // Earliest a customer can pick on the calendar: the fastest urgent option, else the normal time.
  const fastest = Math.min(readyIn, ...express.map((o) => o.minutes));
  const urgentTitle = (o: ExpressOption) =>
    t(o.from_minutes ? "urgentWindow" : "urgentWithin", {
      time: expressWindow(o, t),
    });
  /** Customer picked a time: keep it, and switch to normal or the cheapest urgent option that is ready by then. */
  const pickTime = (iso: string) => {
    const lead = (Date.parse(iso) - nowMs()) / 60_000;
    const tier = tierFor(lead, readyIn, express);
    setPickupAt(iso);
    setUrgent(tier.option?.minutes ?? null);
    setCalOpen(false);
  };
  /** Changing normal/urgent drops a pickup time that would now be too early. */
  const chooseUrgent = (minutes: number | null) => {
    setUrgent(minutes);
    const need = minutes ?? readyIn;
    if (pickupAt && Date.parse(pickupAt) < nowMs() + need * 60_000)
      setPickupAt(null);
  };
  const calcFor = (iso: string) => {
    const tier = tierFor((Date.parse(iso) - nowMs()) / 60_000, readyIn, express);
    const extra = expressFee(tier.option, total);
    return (
      <View style={[s.calc, tier.option && s.calcUrgent]}>
        <Text style={[s.calcText, tier.option && { color: "#B91C1C" }]}>
          {tier.option
            ? `⚡ ${urgentTitle(tier.option)} · + ${money(extra)}`
            : `✓ ${t("noExtraCharge")}`}
        </Text>
        <Text style={s.calcTotal}>
          {t("total")}:{" "}
          {money(
            total +
              fee +
              extra +
              (!tier.option && !delivery && payment === "cash" ? cashFeeAny : 0),
          )}
        </Text>
        {tier.option && <Text style={s.calcSub}>{t("urgentPaysOnline")}</Text>}
      </View>
    );
  };

  if (placed) {
    return (
      <View
        style={[
          s.done,
          { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20 },
        ]}
      >
        <Backdrop variant="yellow" count={14} />
        <View
          style={{
            alignItems: "center",
            gap: 14,
            flex: 1,
            justifyContent: "center",
          }}
        >
          <Animated.View entering={ZoomIn.duration(350)} style={s.check}>
            <Ionicons name="checkmark" size={46} color="#fff" />
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(150)} style={type.title}>
            {t("orderPlaced")}
          </Animated.Text>
          <Animated.View
            entering={FadeInDown.delay(250).duration(300)}
            style={s.codeCard}
          >
            <Text style={type.overline}>{t("pickupCode")}</Text>
            <Text style={s.code}>{placed.code}</Text>
            <Text style={[type.small, { textAlign: "center" }]}>
              {t("orderPlacedSub", { code: placed.code })}
            </Text>
          </Animated.View>
          <Animated.View
            entering={FadeInDown.delay(350).duration(300)}
            style={s.pickupCard}
          >
            <Ionicons
              name="storefront-outline"
              size={20}
              color={colors.brand}
            />
            <View style={{ flex: 1 }}>
              <Text style={type.small}>{t("pickupAt")}</Text>
              <Text style={s.pickupShop}>{shop?.name}</Text>
            </View>
            <Text style={s.total}>{money(placed.total)}</Text>
          </Animated.View>
          {(placed.ready_by || placed.pickup_at) && (
            <Animated.View
              entering={FadeInDown.delay(420).duration(300)}
              style={s.pickupCard}
            >
              <Ionicons name="time-outline" size={20} color={colors.brand} />
              <View style={{ flex: 1, gap: 2 }}>
                {placed.ready_by && (
                  <Text style={type.small}>
                    {t("readyByLine", { when: whenText(placed.ready_by) })}
                  </Text>
                )}
                {placed.pickup_at && (
                  <Text style={type.small}>
                    {t("pickupTimeLine", { when: whenText(placed.pickup_at) })}
                  </Text>
                )}
              </View>
            </Animated.View>
          )}
        </View>
        <View style={{ gap: 10, alignSelf: "stretch", paddingHorizontal: 20 }}>
          {shop && (
            <Btn
              title={t("directions")}
              icon="navigate-outline"
              variant="secondary"
              onPress={() => openDirections(shop, shop.name)}
            />
          )}
          <Btn
            title={t("viewOrders")}
            icon="bag-handle-outline"
            onPress={() => {
              router.dismissAll();
              router.replace("/customer/orders");
            }}
          />
        </View>
      </View>
    );
  }

  const submit = async () => {
    if (!shop || lines.length === 0) return;
    setError(null);
    if (delivery && address.trim().length < 3)
      return setError(t("addressRequired"));
    // Time moved on while the customer was choosing: the picked pickup time may now be too early.
    if (
      !delivery &&
      pickupAt &&
      Date.parse(pickupAt) < nowMs() + needMin * 60_000 - 4 * 60_000
    ) {
      setPickupAt(null);
      return setError(t("pickupTooSoonNow"));
    }
    try {
      const order = await place.mutateAsync({
        shop_id: shop.id,
        items: lines.map((l) => ({
          product_id: l.product.id,
          base_qty: l.baseQty,
        })),
        note: note.trim() || undefined,
        fulfilment: delivery ? "delivery" : "pickup",
        payment: pay,
        delivery: delivery
          ? {
              address: address.trim(),
              latitude: location.latitude,
              longitude: location.longitude,
            }
          : undefined,
        share_location: !delivery && share,
        ...(urgentOpt ? { express_minutes: urgentOpt.minutes } : {}),
        ...(!delivery && pickupAt ? { pickup_at: pickupAt } : {}),
      });
      clearCart(shop.id);
      haptic("success");
      // Online: straight to the payment page; the shop gets the order once it is paid.
      if (pay === "online")
        return router.replace({
          pathname: "/pay/[orderId]",
          params: { orderId: order.id },
        });
      setPlaced(order);
    } catch (e) {
      haptic("warning");
      setError(t(errorKey(e)));
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: skinFor("customer").top[0] }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Backdrop variant="yellow" count={14} />
      <View
        style={[
          s.header,
          { paddingTop: Platform.OS === "ios" ? 14 : insets.top + 8 },
        ]}
      >
        <IconBtn icon="close" onPress={() => router.back()} />
        <Text style={s.poster}>{t("cart")}</Text>
        {lines.length ? (
          <Btn
            title={t("clearCart")}
            variant="ghost"
            size="sm"
            onPress={() => clearCart(shopId)}
          />
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {lines.length === 0 ? (
        <Empty
          icon="cart-outline"
          title={t("nothingInCart")}
          action={
            <Btn
              title={t("continueShopping")}
              size="md"
              onPress={() => router.back()}
            />
          }
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          {shop && (
            <View style={s.card}>
              <View style={s.shopRow}>
                <Thumb
                  uri={shop.photo_url}
                  category={shop.category}
                  size={48}
                  radius={12}
                />
                <View style={{ flex: 1 }}>
                  <Text style={type.heading}>{shop.name}</Text>
                  <Text style={type.small}>
                    {formatDistance(distanceMeters(location, shop))} ·{" "}
                    {t("minWalk", {
                      n: walkMinutes(distanceMeters(location, shop)),
                    })}
                  </Text>
                </View>
              </View>
            </View>
          )}

          <View style={[s.card, { paddingVertical: 4 }]}>
            {lines.map((l, i) => {
              const step = cartStep(l.product);
              return (
                <View key={l.product.id} style={[s.line, i > 0 && s.lineSep]}>
                  <Thumb
                    uri={l.product.image_url}
                    category={shop?.category}
                    size={48}
                    radius={10}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.lineName} numberOfLines={1}>
                      {pName(l.product, lang)}
                    </Text>
                    <Text style={s.linePrice}>
                      {money(lineTotal(l.product, l.baseQty))}
                    </Text>
                  </View>
                  <QtyStepper
                    compact
                    label={formatBaseQty(l.baseQty, l.product.unit, t)}
                    onMinus={() => setCartQty(l.product, l.baseQty - step)}
                    onPlus={() => setCartQty(l.product, l.baseQty + step)}
                  />
                  <Tap
                    onPress={() => {
                      haptic("light");
                      setCartQty(l.product, 0);
                    }}
                    style={s.removeBtn}
                    accessibilityLabel={`${t("remove")} ${pName(l.product, lang)}`}
                  >
                    <Ionicons name="trash-outline" size={18} color="#DC2626" />
                  </Tap>
                </View>
              );
            })}
          </View>

          {/* Pickup or home delivery */}
          <Text style={s.section}>{t("howToGet")}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Choice
              active={!delivery}
              emoji="🚶"
              title={t("pickupOption")}
              sub={t("pickupOptionSub")}
              onPress={() => setMode("pickup")}
            />
            <Choice
              active={delivery}
              emoji="🛵"
              title={t("deliveryOption")}
              sub={
                quote?.available
                  ? t("deliveryOptionSub", {
                      fee: money(quote.fee),
                      km: String(quote.km),
                    })
                  : quote?.tooFar
                    ? t("deliveryTooFar", {
                        km: String(shop?.delivery_max_km ?? ""),
                      })
                    : t("deliveryNotOffered")
              }
              disabled={!quote?.available}
              onPress={() => setMode("delivery")}
            />
          </View>
          {delivery && (
            <Animated.View
              entering={FadeInDown.duration(250)}
              style={{ gap: 6 }}
            >
              <TextField
                label={t("deliveryAddress")}
                placeholder={t("deliveryAddressHint")}
                icon="home-outline"
                value={address}
                onChangeText={setAddress}
                maxLength={300}
                multiline
              />
              <Text style={s.hint}>
                📍{" "}
                {t("deliveryToPin", {
                  place:
                    locationLabel ||
                    `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`,
                })}
              </Text>
            </Animated.View>
          )}

          {/* When it will be ready: normal, or urgent for an extra charge set by the shop */}
          {(readyIn > 0 || (shop?.express?.length ?? 0) > 0) && (
            <>
              <Text style={s.section}>{t("whenNeeded")}</Text>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row" }}>
                  <Choice
                    active={!urgentOpt}
                    emoji="🕒"
                    title={t("normalTime")}
                    sub={
                      readyIn
                        ? t("readyInLabel", { time: durationText(readyIn, t) })
                        : t("readySoon")
                    }
                    onPress={() => chooseUrgent(null)}
                  />
                </View>
                {shop?.express?.map((o) => (
                  <View key={o.minutes} style={{ flexDirection: "row" }}>
                    <Choice
                      active={urgent === o.minutes}
                      emoji="⚡"
                      title={urgentTitle(o)}
                      sub={`+ ${money(expressFee(o, total))}${o.fee_type === "percent" ? ` (${o.fee}%)` : ""}`}
                      onPress={() => chooseUrgent(o.minutes)}
                    />
                  </View>
                ))}
              </View>
            </>
          )}

          {/* Pickup time */}
          {!delivery && (
            <>
              <Text style={s.section}>{t("pickupTimeTitle")}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
                style={{ marginHorizontal: -16 }}
              >
                <View style={{ width: 8 }} />
                <Tap
                  onPress={() => setPickupAt(null)}
                  style={[s.slot, !pickupAt && s.slotOn]}
                >
                  <Text style={[s.slotText, !pickupAt && { color: "#fff" }]}>
                    {t("whenReady")}
                  </Text>
                </Tap>
                <Tap
                  onPress={() => setCalOpen(true)}
                  style={[s.slot, s.calChip]}
                  accessibilityLabel={t("chooseDateTime")}
                >
                  <Text style={[s.slotText, { color: "#0E7C66" }]}>
                    📅 {t("chooseDateTime")}
                  </Text>
                </Tap>
                {pickupAt && !slots.includes(pickupAt) && (
                  <Tap
                    onPress={() => setCalOpen(true)}
                    style={[s.slot, s.slotOn]}
                  >
                    <Text style={[s.slotText, { color: "#fff" }]}>
                      {whenText(pickupAt)}
                    </Text>
                  </Tap>
                )}
                {slots.map((iso) => (
                  <Tap
                    key={iso}
                    onPress={() => pickTime(iso)}
                    style={[s.slot, pickupAt === iso && s.slotOn]}
                  >
                    <Text
                      style={[
                        s.slotText,
                        pickupAt === iso && { color: "#fff" },
                      ]}
                    >
                      {whenText(iso)}
                    </Text>
                  </Tap>
                ))}
                <View style={{ width: 8 }} />
              </ScrollView>
              {pickupAt && calcFor(pickupAt)}
              <DateTimeSheet
                visible={calOpen}
                title={t("chooseDateTime")}
                earliest={new Date(nowMs() + fastest * 60_000)}
                hours={activeHours(shop)}
                value={pickupAt}
                footer={calcFor}
                onPick={pickTime}
                onClose={() => setCalOpen(false)}
              />
            </>
          )}

          {/* Payment */}
          <Text style={s.section}>{t("paymentTitle")}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Choice
              active={pay === "cash"}
              emoji="💵"
              title={t("payAtShop")}
              sub={
                cashFeeAny > 0
                  ? `${t("payAtShopSub")} · + ${money(cashFeeAny)}`
                  : t("payAtShopSub")
              }
              disabled={payFirst}
              onPress={() => setPayment("cash")}
            />
            <Choice
              active={pay === "online"}
              emoji="📲"
              title={t("payOnline")}
              sub={t("payOnlineSub")}
              onPress={() => setPayment("online")}
            />
          </View>
          {payFirst && (
            <Banner
              tone="info"
              icon="card-outline"
              text={delivery ? t("deliveryPaysOnline") : t("urgentPaysOnline")}
            />
          )}

          {/* Live location for the shop (pickup) */}
          {!delivery && (
            <View style={s.shareRow}>
              <Text style={{ fontSize: 24 }}>📍</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.shareTitle}>{t("shareLiveLocation")}</Text>
                <Text style={s.hint}>{t("shareLiveLocationSub")}</Text>
              </View>
              <Toggle value={share} onChange={setShare} />
            </View>
          )}

          <TextField
            label={t("noteForShop")}
            icon="chatbubble-ellipses-outline"
            value={note}
            onChangeText={setNote}
            maxLength={300}
            multiline
          />

          <View style={[s.card, { padding: 16, gap: 10 }]}>
            <View style={s.sumRow}>
              <Text style={type.body}>{t("items", { n: lines.length })}</Text>
              <Text style={type.body}>{money(total + saved)}</Text>
            </View>
            {saved > 0 && (
              <View style={s.sumRow}>
                <Text
                  style={[type.body, { color: "#7C3AED", fontWeight: "800" }]}
                >
                  {t("offer")}
                </Text>
                <Text
                  style={[type.body, { color: "#7C3AED", fontWeight: "800" }]}
                >
                  − {money(saved)}
                </Text>
              </View>
            )}
            {delivery && (
              <View style={s.sumRow}>
                <Text style={type.body}>
                  🛵 {t("deliveryFee")} · {quote!.km} km
                </Text>
                <Text style={type.body}>{money(fee)}</Text>
              </View>
            )}
            {urgentFee > 0 && (
              <View style={s.sumRow}>
                <Text
                  style={[type.body, { color: "#B91C1C", fontWeight: "800" }]}
                >
                  ⚡ {t("urgentFee")}
                </Text>
                <Text
                  style={[type.body, { color: "#B91C1C", fontWeight: "800" }]}
                >
                  {money(urgentFee)}
                </Text>
              </View>
            )}
            {cashFee > 0 && (
              <View style={s.sumRow}>
                <Text style={type.body}>💵 {t("cashFee")}</Text>
                <Text style={type.body}>{money(cashFee)}</Text>
              </View>
            )}
            <View
              style={[
                s.sumRow,
                {
                  borderTopWidth: 1,
                  borderTopColor: colors.line,
                  paddingTop: 10,
                },
              ]}
            >
              <Text style={type.heading}>{t("total")}</Text>
              <Text style={s.total}>{money(grand)}</Text>
            </View>
            {saved > 0 && (
              <View style={s.savedNote}>
                <Ionicons name="flash" size={16} color="#fff" />
                <Text style={s.savedText}>
                  {t("youSave", { amount: money(saved) })}
                </Text>
              </View>
            )}
            {!delivery && pay === "cash" && (
              <View style={s.payNote}>
                <Ionicons
                  name="walk-outline"
                  size={18}
                  color={colors.brandDark}
                />
                <Text style={s.payText}>{t("pickupNote")}</Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {lines.length > 0 && (
        <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
          {error && <Banner tone="error" text={error} />}
          {shop && !shop.is_open && (
            <Banner tone="warn" text={t("shopClosedBanner")} />
          )}
          <Btn
            title={
              place.isPending
                ? t("placingOrder")
                : `${pay === "online" ? t("continueToPay") : t("placeOrder")} · ${money(grand)}`
            }
            icon={pay === "online" ? "card-outline" : "bag-check-outline"}
            onPress={submit}
            loading={place.isPending}
            disabled={!shop?.is_open}
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Big tappable option card (pickup / delivery, cash / online). */
function Choice({
  active,
  emoji,
  title,
  sub,
  onPress,
  disabled,
}: {
  active: boolean;
  emoji: string;
  title: string;
  sub: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      style={[s.choice, active && s.choiceOn, disabled && { opacity: 0.5 }]}
    >
      <View style={s.choiceTop}>
        <Text style={{ fontSize: 26 }}>{emoji}</Text>
        <View style={[s.radio, active && s.radioOn]}>
          {active && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
      </View>
      <Text style={[s.choiceTitle, active && { color: "#0B5D2E" }]}>
        {title}
      </Text>
      <Text style={s.choiceSub} numberOfLines={2}>
        {sub}
      </Text>
    </Tap>
  );
}

const s = themed(() =>
  StyleSheet.create({
    section: {
      fontSize: 15,
      fontWeight: "900",
      color: "#3D2600",
      marginTop: 4,
      marginBottom: -4,
      textTransform: "uppercase",
      letterSpacing: 0.6,
    },
    choice: {
      flex: 1,
      backgroundColor: "#FFFFFF",
      borderRadius: 20,
      padding: 14,
      gap: 4,
      borderWidth: 2.5,
      borderColor: "transparent",
      shadowColor: "#3D2600",
      shadowOpacity: 0.1,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    choiceOn: { borderColor: "#16A34A", backgroundColor: "#F0FDF4" },
    choiceTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    radio: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: "#D1D5DB",
      alignItems: "center",
      justifyContent: "center",
    },
    radioOn: { backgroundColor: "#16A34A", borderColor: "#16A34A" },
    choiceTitle: { fontSize: 15, fontWeight: "900", color: colors.ink },
    choiceSub: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.muted,
      lineHeight: 16,
    },
    hint: { fontSize: 12, fontWeight: "600", color: "#7A5A1A", lineHeight: 17 },
    shareRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: "#FFFFFF",
      borderRadius: 20,
      padding: 14,
    },
    shareTitle: { fontSize: 14, fontWeight: "800", color: colors.ink },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
    poster: {
      fontSize: 26,
      fontWeight: "900",
      color: "#FFFFFF",
      textShadowColor: "#3D2600",
      textShadowOffset: { width: 2, height: 3 },
      textShadowRadius: 0.5,
    },
    card: {
      backgroundColor: "#FFFFFF",
      borderRadius: 22,
      paddingHorizontal: 14,
      shadowColor: "#3D2600",
      shadowOpacity: 0.12,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    shopRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 12,
    },
    line: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 12,
    },
    lineSep: { borderTopWidth: 1, borderTopColor: colors.line },
    lineName: { fontSize: 15, fontWeight: "700", color: colors.ink },
    linePrice: { fontSize: 14, fontWeight: "700", color: colors.brandDark },
    slot: {
      paddingHorizontal: 14,
      height: 40,
      borderRadius: 20,
      backgroundColor: "#fff",
      borderWidth: 1,
      borderColor: "#E5E7EB",
      alignItems: "center",
      justifyContent: "center",
    },
    slotOn: { backgroundColor: "#0E7C66", borderColor: "#0E7C66" },
    slotText: { fontSize: 13, fontWeight: "800", color: "#334155" },
    removeBtn: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: "#FEF2F2",
      alignItems: "center",
      justifyContent: "center",
    },
    calChip: { borderColor: "#0E7C66", borderWidth: 1.5, backgroundColor: "#ECFDF5" },
    calc: {
      backgroundColor: "#ECFDF5",
      borderRadius: 16,
      padding: 12,
      gap: 2,
      borderWidth: 1,
      borderColor: "#A7F3D0",
    },
    calcUrgent: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
    calcText: { fontSize: 14, fontWeight: "800", color: "#047857" },
    calcTotal: { fontSize: 16, fontWeight: "900", color: colors.ink },
    calcSub: { fontSize: 12, fontWeight: "600", color: "#64748B" },
    sumRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    total: {
      fontSize: 22,
      fontWeight: "800",
      color: colors.ink,
      letterSpacing: -0.4,
    },
    savedNote: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      padding: 10,
      borderRadius: 12,
      backgroundColor: "#7C3AED",
    },
    savedText: { color: "#fff", fontWeight: "900", fontSize: 14 },
    payNote: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.brandSoft,
      padding: 12,
      borderRadius: 12,
    },
    payText: {
      flex: 1,
      color: colors.brandDark,
      fontWeight: "600",
      fontSize: 13,
    },
    footer: {
      paddingHorizontal: 16,
      paddingTop: 12,
      gap: 10,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      backgroundColor: "#FFF4CF",
    },
    done: { flex: 1, backgroundColor: "#F9BC3A", alignItems: "center" },
    check: {
      width: 84,
      height: 84,
      borderRadius: 42,
      backgroundColor: colors.open,
      alignItems: "center",
      justifyContent: "center",
    },
    codeCard: {
      alignItems: "center",
      gap: 6,
      backgroundColor: colors.card,
      borderRadius: 24,
      paddingVertical: 20,
      paddingHorizontal: 28,
      borderWidth: 3,
      borderColor: "#FFE14D",
      marginTop: 6,
    },
    code: {
      fontSize: 44,
      fontWeight: "800",
      color: colors.ink,
      letterSpacing: 10,
    },
    pickupCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.line,
      marginHorizontal: 20,
      alignSelf: "stretch",
    },
    pickupShop: { fontSize: 16, fontWeight: "800", color: colors.ink },
  }),
);
