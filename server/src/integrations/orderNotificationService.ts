import { Customer, Pharmacy } from "../models/index.js";
import { dispatchOrderNotification } from "./n8n/n8nService.js";
import { getWhatsAppProvider, normalizePkChatId } from "./waha/wahaService.js";

export interface OrderNotificationExtra {
  note?: string;
  riderName?: string;
  riderPhone?: string;
}

function buildOrderWhatsAppMessage(
  order: any,
  pharmacy: { name?: string; phone?: string; address?: string } | null,
  customerName: string,
  extra?: OrderNotificationExtra
): string {
  const pharmName = pharmacy?.name || "Sehat Stock Pharmacy";
  const pharmPhone = pharmacy?.phone || "";
  const pharmAddress = pharmacy?.address || "";
  const ordNo = order.orderNumber;
  const total = order.totalAmount;

  switch (order.status) {
    case "PENDING":
      return `Assalam-o-Alaikum ${customerName}! Your order ${ordNo} at ${pharmName} (PKR ${total}) has been received and is pending confirmation.`;
    case "PRESCRIPTION_REVIEW":
      return `Assalam-o-Alaikum ${customerName}! Your prescription order ${ordNo} at ${pharmName} (PKR ${total}) has been received and queued for pharmacist verification.`;
    case "ACCEPTED":
      return `Order Confirmed! Assalam-o-Alaikum ${customerName}, your order ${ordNo} at ${pharmName} (PKR ${total}) has been confirmed and is being prepared.`;
    case "PREPARING":
      return `Order Update (${ordNo}): ${pharmName} is currently packing your medicines.`;
    case "READY_FOR_PICKUP":
      return `Ready for Pickup! Your order ${ordNo} is ready for collection at ${pharmName}${pharmAddress ? ` (${pharmAddress})` : ""}.`;
    case "OUT_FOR_DELIVERY": {
      const rider = extra?.riderName
        ? ` Rider: ${extra.riderName}${extra.riderPhone ? ` (${extra.riderPhone})` : ""}.`
        : "";
      const cod = order.paymentMethod === "COD" ? ` Please keep PKR ${total} ready.` : "";
      return `Out for Delivery! Your order ${ordNo} from ${pharmName} is on the way.${rider}${cod}`;
    }
    case "DELIVERED":
      return `Delivered! Your order ${ordNo} from ${pharmName} has been delivered. Thank you for choosing Sehat Stock!`;
    case "CANCELLED":
    case "REJECTED":
      return `Order Update (${ordNo}): Your order status at ${pharmName} is now ${order.status}.${extra?.note ? ` Note: ${extra.note}` : ""}${pharmPhone ? ` Support: ${pharmPhone}` : ""}`;
    default:
      return `Sehat Stock Order ${ordNo} update at ${pharmName}: ${String(order.status).replace(/_/g, " ")}.`;
  }
}

/**
 * Sends order lifecycle & delivery notifications through n8n Workflow A,
 * falling back directly to WAHA when n8n is unconfigured or unavailable.
 */
export async function notifyCustomerOrderEvent(
  tenantId: string,
  orderDoc: any,
  extra?: OrderNotificationExtra
): Promise<void> {
  const orderObj = typeof orderDoc?.toObject === "function" ? orderDoc.toObject() : orderDoc;
  if (!orderObj) return;

  const [customer, pharmacy] = await Promise.all([
    orderObj.customerId
      ? Customer.findOne({ _id: orderObj.customerId, tenantId }).select("name phone whatsappOptIn").lean()
      : null,
    Pharmacy.findOne({ tenantId }).select("name phone address").lean(),
  ]);

  const rawPhone = String(orderObj.deliveryAddress?.phone || customer?.phone || "").trim();
  const optedIn = customer ? customer.whatsappOptIn !== false : true;
  const whatsappChatId = rawPhone && optedIn ? normalizePkChatId(rawPhone) : "";
  const whatsappText = buildOrderWhatsAppMessage(orderObj, pharmacy, customer?.name || "Customer", extra);

  const enrichedPayload: Record<string, unknown> = {
    ...orderObj,
    customerName: customer?.name || "Customer",
    customerPhone: rawPhone,
    whatsappChatId,
    whatsappText,
  };

  let n8nDispatched = false;
  try {
    const n8nRes = await dispatchOrderNotification(tenantId, enrichedPayload);
    n8nDispatched = Boolean(n8nRes?.dispatched);
  } catch {
    n8nDispatched = false;
  }

  // Send directly via WAHA/Meta only if n8n did not already accept it (prevents duplicate WhatsApp messages)
  if (!n8nDispatched && whatsappChatId) {
    try {
      const wa = getWhatsAppProvider();
      await wa.sendText({
        tenantId,
        toPhone: rawPhone,
        text: whatsappText,
        customerId: orderObj.customerId?.toString(),
        eventKey: `wa-ord-${orderObj._id}-${orderObj.status}-${Date.now()}`,
      });
    } catch {
      // Non-fatal: WAHA may be disconnected or unlinked during local tests
    }
  }
}
