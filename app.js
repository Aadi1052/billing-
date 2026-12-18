(() => {
  "use strict";

  const STORAGE_KEYS = {
    settings: "dukan_bill_settings_v1",
    items: "dukan_bill_items_v1",
    bills: "dukan_bill_history_v1",
    khata: "dukan_bill_khata_v1",
    auth: "dukan_bill_auth_v1",
  };

  const DEFAULT_AUTH = {
    username: "Owner",
    pin: "1234",
    isLoggedIn: true,
  };

  const DEFAULT_SETTINGS = {
    shopName: "Campa Beverage Agencies",
    tagline: "Authorized Campa Wholesale & Retail Distributor",
    address: "Main Market Road, Near Transport Nagar",
    phone: "9876543210",
    countryCode: "91",
    gstin: "",
    upi: "",
    billPrefix: "CMP-",
    nextBillNo: 101,
    footerNote: "Thank you for your order! Visit again 🙏",
  };

  const DEFAULT_ITEMS = [
    { id: "campa-1", name: "Campa Cola 200ml (24 pcs)", category: "Campa Cola", price: 195, unit: "case" },
    { id: "campa-2", name: "Campa Cola 500ml (24 pcs)", category: "Campa Cola", price: 390, unit: "case" },
    { id: "campa-3", name: "Campa Cola 2 Ltr (9 pcs)", category: "Campa Cola", price: 540, unit: "case" },
    { id: "campa-4", name: "Campa Lemon 200ml (24 pcs)", category: "Campa Lemon", price: 195, unit: "case" },
    { id: "campa-5", name: "Campa Lemon 500ml (24 pcs)", category: "Campa Lemon", price: 390, unit: "case" },
    { id: "campa-6", name: "Campa Orange 200ml (24 pcs)", category: "Campa Orange", price: 195, unit: "case" },
    { id: "campa-7", name: "Campa Orange 500ml (24 pcs)", category: "Campa Orange", price: 390, unit: "case" },
    { id: "campa-8", name: "Campa Power Up 250ml Can (24 pcs)", category: "Energy & Cans", price: 420, unit: "case" },
    { id: "campa-9", name: "Campa Cricket 250ml (24 pcs)", category: "Energy & Cans", price: 360, unit: "case" },
    { id: "campa-10", name: "Campa Berry Kick 200ml (24 pcs)", category: "Flavours", price: 200, unit: "case" },
    { id: "campa-11", name: "Packaged Water 1 Ltr (12 pcs)", category: "Water", price: 120, unit: "case" },
    { id: "campa-12", name: "Packaged Water 500ml (24 pcs)", category: "Water", price: 140, unit: "case" },
  ];

  const state = {
    settings: loadFromStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS),
    items: loadFromStorage(STORAGE_KEYS.items, DEFAULT_ITEMS),
    bills: loadFromStorage(STORAGE_KEYS.bills, []),
    khata: loadFromStorage(STORAGE_KEYS.khata, []),
    auth: loadFromStorage(STORAGE_KEYS.auth, DEFAULT_AUTH),
    cart: [],
    currentBillId: null,
    currentBillNumber: "",
    currentBillCreatedAt: null,
    lastSubmittedBill: null,
  };

  const $ = (id) => document.getElementById(id);

  function loadFromStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return structuredClone(fallback);
      const parsed = JSON.parse(raw);
      if (Array.isArray(fallback)) {
        return Array.isArray(parsed) ? parsed : structuredClone(fallback);
      }
      return { ...fallback, ...parsed };
    } catch {
      return structuredClone(fallback);
    }
  }

  function saveToStorage(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function formatCurrency(value) {
    const num = roundMoney(value || 0);
    return "₹" + num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatQty(qty) {
    const num = Number(qty);
    return Number.isInteger(num) ? String(num) : String(roundMoney(num));
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBillNumber(prefix, num) {
    const cleanPrefix = (prefix || "INV-").trim();
    const padded = String(num).padStart(4, "0");
    return `${cleanPrefix}${padded}`;
  }

  function formatDateTime(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.remove("show"), 2700);
  }

  // ==================== LEFT 3-LINE MENU DRAWER & NAVIGATION ====================
  function openDrawer() {
    if (!state.auth.isLoggedIn) {
      showToast("Pehle Dukan Login karein.");
      $("loginUsernameInput").focus();
      return;
    }
    $("sideDrawer").classList.add("open");
    $("drawerBackdrop").classList.add("open");
    $("sideDrawer").setAttribute("aria-hidden", "false");
    $("menuToggleBtn").setAttribute("aria-expanded", "true");
  }

  function closeDrawer() {
    $("sideDrawer").classList.remove("open");
    $("drawerBackdrop").classList.remove("open");
    $("sideDrawer").setAttribute("aria-hidden", "true");
    $("menuToggleBtn").setAttribute("aria-expanded", "false");
  }

  function switchTab(tabName) {
    document.querySelectorAll(".drawer-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    closeDrawer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== DUKAN LOGIN / LOGOUT ====================
  function renderAuthUI() {
    const loggedIn = Boolean(state.auth.isLoggedIn);
    $("loggedInControls").classList.toggle("hidden", !loggedIn);
    $("loginOpenBtn").classList.toggle("hidden", loggedIn);
    $("loginOverlay").classList.toggle("hidden", loggedIn);
    $("mainContainer").classList.toggle("hidden", !loggedIn);

    $("headerUserBadge").textContent = `👤 ${state.auth.username || "Owner"}`;
    $("loginErrorMsg").classList.add("hidden");

    const isDefaultPin = (state.auth.pin || "1234") === "1234";
    $("loginHintText").classList.toggle("hidden", !isDefaultPin);

    if (!loggedIn) {
      closeDrawer();
      $("loginUsernameInput").value = state.auth.username || "Owner";
      $("loginPinInput").value = "";
    }
  }

  // ==================== BILLING CALCULATIONS ====================
  function getBillTotals() {
    const subtotal = roundMoney(
      state.cart.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0)
    );
    const rawDiscount = Math.max(0, Number($("discountInput").value) || 0);
    const discountType = $("discountType").value;
    let discountAmount = discountType === "percent" ? (subtotal * rawDiscount) / 100 : rawDiscount;
    discountAmount = roundMoney(Math.min(subtotal, discountAmount));

    const grandTotal = Math.max(0, roundMoney(subtotal - discountAmount));

    const paymentMode = $("paymentModeSelect").value;
    const paidRaw = $("paidAmountInput").value.trim();

    let paidAmount;
    if (paidRaw === "") {
      paidAmount = paymentMode === "Credit / Udhar" ? 0 : grandTotal;
    } else {
      paidAmount = Math.max(0, Math.min(grandTotal, roundMoney(Number(paidRaw) || 0)));
    }

    const dueAmount = roundMoney(Math.max(0, grandTotal - paidAmount));

    return {
      subtotal,
      rawDiscount,
      discountType,
      discountAmount,
      grandTotal,
      paidAmount,
      dueAmount,
    };
  }

  function buildCurrentBillObject() {
    const totals = getBillTotals();
    if (!state.currentBillNumber) {
      state.currentBillNumber = formatBillNumber(state.settings.billPrefix, state.settings.nextBillNo);
    }
    if (!state.currentBillCreatedAt) {
      state.currentBillCreatedAt = new Date().toISOString();
    }
    return {
      id: state.currentBillId || `bill_${Date.now()}`,
      billNo: state.currentBillNumber,
      createdAt: state.currentBillCreatedAt,
      customerName: $("customerName").value.trim(),
      customerAddress: $("customerAddress").value.trim(),
      customerPhone: $("customerPhone").value.trim(),
      paymentMode: $("paymentModeSelect").value,
      note: $("billNotesInput").value.trim(),
      items: state.cart.map((item) => ({ ...item })),
      ...totals,
    };
  }

  // ==================== RENDER SHOP DETAILS ====================
  function renderShopDetails() {
    const s = state.settings;
    $("headerShopName").textContent = s.shopName || "My Dukan";
    $("headerShopMeta").textContent = s.tagline || "Billing & Khata Book";
    $("drawerShopName").textContent = s.shopName || "My Dukan";
    $("drawerShopPhone").textContent = s.phone ? `📞 ${s.phone}` : "";

    $("rShopName").textContent = s.shopName || "My Dukan";

    const taglineEl = $("rShopTagline");
    taglineEl.textContent = s.tagline || "";
    taglineEl.classList.toggle("hidden", !s.tagline);

    const addressEl = $("rShopAddress");
    addressEl.textContent = s.address || "";
    addressEl.classList.toggle("hidden", !s.address);

    const phoneEl = $("rShopPhone");
    phoneEl.textContent = s.phone ? `Ph: ${s.phone}` : "";
    phoneEl.classList.toggle("hidden", !s.phone);

    const gstinEl = $("rShopGstin");
    gstinEl.textContent = s.gstin ? `GSTIN: ${s.gstin}` : "";
    gstinEl.classList.toggle("hidden", !s.gstin);

    const upiEl = $("rUpiNote");
    upiEl.textContent = s.upi ? `UPI Pay: ${s.upi}` : "";
    upiEl.classList.toggle("hidden", !s.upi);

    $("rFooterNote").textContent = s.footerNote || "Thank you! Visit again 🙏";

    $("settingShopName").value = s.shopName || "";
    $("settingTagline").value = s.tagline || "";
    $("settingAddress").value = s.address || "";
    $("settingPhone").value = s.phone || "";
    $("settingCountryCode").value = s.countryCode || "91";
    $("settingGstin").value = s.gstin || "";
    $("settingUpi").value = s.upi || "";
    $("settingBillPrefix").value = s.billPrefix || "INV-";
    $("settingNextBillNo").value = s.nextBillNo || 1;
    $("settingFooterNote").value = s.footerNote || "";
    $("settingLoginUser").value = state.auth.username || "Owner";
    $("settingLoginPin").value = state.auth.pin || "1234";
  }

  // ==================== RENDER CATALOG PICKER (BILLING TAB) ====================
  function renderBillingCatalog() {
    const dropdown = $("billingDropdownSelect");
    const emptyEl = $("billingEmptyCatalog");
    const selectForm = $("selectItemForm");
    $("drawerItemCount").textContent = String(state.items.length);

    if (state.items.length === 0) {
      dropdown.innerHTML = `<option value="">-- No items available --</option>`;
      emptyEl.classList.remove("hidden");
      selectForm.classList.add("hidden");
      return;
    }

    emptyEl.classList.add("hidden");
    selectForm.classList.remove("hidden");

    const previousValue = dropdown.value;
    dropdown.innerHTML =
      `<option value="">-- Select Item --</option>` +
      state.items
        .map(
          (item) =>
            `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)} — ₹${Number(item.price).toFixed(2)}/${escapeHtml(item.unit)}</option>`
        )
        .join("");

    if (previousValue && state.items.some((i) => i.id === previousValue)) {
      dropdown.value = previousValue;
    }
  }

  // ==================== CART ACTIONS ====================
  function addItemToCart(itemObj, qty = 1) {
    const existing = state.cart.find(
      (c) =>
        (itemObj.id && c.itemId === itemObj.id && Number(c.price) === Number(itemObj.price)) ||
        (!itemObj.id && c.name.toLowerCase() === itemObj.name.toLowerCase() && Number(c.price) === Number(itemObj.price))
    );

    if (existing) {
      existing.qty = roundMoney(Number(existing.qty) + Number(qty));
    } else {
      state.cart.push({
        lineId: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: itemObj.id || null,
        name: itemObj.name,
        price: roundMoney(itemObj.price),
        unit: itemObj.unit || "pcs",
        qty: roundMoney(qty),
      });
    }

    renderCartAndReceipt();
  }

  function updateCartLine(lineId, updates) {
    const line = state.cart.find((c) => c.lineId === lineId);
    if (!line) return;
    if (updates.qty !== undefined) {
      const nextQty = Number(updates.qty);
      if (nextQty <= 0 || Number.isNaN(nextQty)) {
        state.cart = state.cart.filter((c) => c.lineId !== lineId);
      } else {
        line.qty = roundMoney(nextQty);
      }
    }
    if (updates.price !== undefined) {
      line.price = Math.max(0, roundMoney(Number(updates.price) || 0));
    }
    renderCartAndReceipt();
  }

  function removeCartLine(lineId) {
    state.cart = state.cart.filter((c) => c.lineId !== lineId);
    renderCartAndReceipt();
  }

  function resetCurrentBill() {
    state.cart = [];
    state.currentBillId = null;
    state.currentBillNumber = formatBillNumber(state.settings.billPrefix, state.settings.nextBillNo);
    state.currentBillCreatedAt = new Date().toISOString();

    $("customerName").value = "";
    $("customerAddress").value = "";
    $("customerPhone").value = "";
    $("discountInput").value = "0";
    $("paymentModeSelect").value = "Cash";
    $("paidAmountInput").value = "";
    $("billNotesInput").value = "";

    renderCartAndReceipt();
  }

  // ==================== RENDER CART & RECEIPT PREVIEW ====================
  function renderCartAndReceipt() {
    const tbody = $("cartTableBody");
    const emptyCart = $("emptyCartState");

    $("cartItemCountText").textContent = `${state.cart.length} item${state.cart.length === 1 ? "" : "s"} added`;

    if (state.cart.length === 0) {
      tbody.innerHTML = "";
      emptyCart.classList.remove("hidden");
    } else {
      emptyCart.classList.add("hidden");
      tbody.innerHTML = state.cart
        .map((line) => {
          const lineAmt = roundMoney(Number(line.price) * Number(line.qty));
          return `
            <tr data-line-id="${escapeHtml(line.lineId)}">
              <td>
                <strong>${escapeHtml(line.name)}</strong>
                <div class="muted">${escapeHtml(line.unit)}</div>
              </td>
              <td class="num">
                <input
                  type="number"
                  class="rate-inline-input"
                  min="0"
                  step="0.01"
                  value="${Number(line.price)}"
                  data-action="rate"
                  aria-label="Rate for ${escapeHtml(line.name)}"
                />
              </td>
              <td class="center">
                <div class="qty-stepper">
                  <button type="button" data-action="dec" aria-label="Decrease quantity">-</button>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value="${Number(line.qty)}"
                    data-action="qty"
                    aria-label="Quantity for ${escapeHtml(line.name)}"
                  />
                  <button type="button" data-action="inc" aria-label="Increase quantity">+</button>
                </div>
              </td>
              <td class="num"><strong>₹${lineAmt.toFixed(2)}</strong></td>
              <td class="center">
                <button type="button" class="remove-btn" data-action="remove" title="Remove item">✕</button>
              </td>
            </tr>
          `;
        })
        .join("");
    }

    if (!state.currentBillNumber) {
      state.currentBillNumber = formatBillNumber(state.settings.billPrefix, state.settings.nextBillNo);
    }
    if (!state.currentBillCreatedAt) {
      state.currentBillCreatedAt = new Date().toISOString();
    }

    const bill = buildCurrentBillObject();

    // Compact summary bar in billing form
    $("summaryBillNo").textContent = bill.billNo;
    $("summarySubtotal").textContent = formatCurrency(bill.subtotal);
    $("summaryGrandTotal").textContent = formatCurrency(bill.grandTotal);

    // Due banner in billing form
    const dueBanner = $("billingDueBanner");
    dueBanner.classList.toggle("hidden", bill.dueAmount <= 0);
    $("billingDueBannerAmt").textContent = formatCurrency(bill.dueAmount);

    $("rBillNo").textContent = bill.billNo;
    $("rBillDate").textContent = formatDateTime(bill.createdAt);
    $("rPaymentMode").textContent = bill.paymentMode;

    $("rCustomerRow").classList.toggle("hidden", !bill.customerName);
    $("rCustomerName").textContent = bill.customerName;

    $("rCustomerAddressRow").classList.toggle("hidden", !bill.customerAddress);
    $("rCustomerAddress").textContent = bill.customerAddress;

    $("rCustomerPhoneRow").classList.toggle("hidden", !bill.customerPhone);
    $("rCustomerPhone").textContent = bill.customerPhone;

    const rItemsBody = $("rItemsBody");
    if (bill.items.length === 0) {
      rItemsBody.innerHTML = `<tr><td colspan="4" class="r-empty">No items added yet</td></tr>`;
    } else {
      rItemsBody.innerHTML = bill.items
        .map((item) => {
          const amt = roundMoney(item.price * item.qty);
          return `
            <tr>
              <td>${escapeHtml(item.name)}</td>
              <td class="num">${formatQty(item.qty)} ${escapeHtml(item.unit)}</td>
              <td class="num">${Number(item.price).toFixed(2)}</td>
              <td class="num">${amt.toFixed(2)}</td>
            </tr>
          `;
        })
        .join("");
    }

    $("rSubtotal").textContent = formatCurrency(bill.subtotal);

    const hasDiscount = bill.discountAmount > 0;
    $("rDiscountRow").classList.toggle("hidden", !hasDiscount);
    if (hasDiscount) {
      $("rDiscountLabel").textContent =
        bill.discountType === "percent" ? `Discount (${bill.rawDiscount}%)` : "Discount";
      $("rDiscount").textContent = `-${formatCurrency(bill.discountAmount)}`;
    }

    $("rGrandTotal").textContent = formatCurrency(bill.grandTotal);

    const hasDue = bill.dueAmount > 0;
    $("rPaidRow").classList.toggle("hidden", !hasDue);
    $("rDueRow").classList.toggle("hidden", !hasDue);
    if (hasDue) {
      $("rPaidAmt").textContent = formatCurrency(bill.paidAmount);
      $("rDueAmt").textContent = formatCurrency(bill.dueAmount);
    }

    const billNoteEl = $("rBillNote");
    billNoteEl.textContent = bill.note ? `Note: ${bill.note}` : "";
    billNoteEl.classList.toggle("hidden", !bill.note);
  }

  // ==================== WHATSAPP FORMATTING & SENDING ====================
  function generateWhatsAppMessage(bill) {
    const s = state.settings;
    const lines = [];

    lines.push(`*${s.shopName || "My Dukan"}*`);
    if (s.tagline) lines.push(`_${s.tagline}_`);
    if (s.address) lines.push(`📍 ${s.address}`);
    if (s.phone) lines.push(`📞 Shop Ph: ${s.phone}`);
    if (s.gstin) lines.push(`GSTIN: ${s.gstin}`);

    lines.push("--------------------------------");
    lines.push(`*Bill No:* ${bill.billNo}`);
    lines.push(`*Date:* ${formatDateTime(bill.createdAt)}`);
    if (bill.customerName) lines.push(`*Customer:* ${bill.customerName}`);
    if (bill.customerAddress) lines.push(`*Address:* ${bill.customerAddress}`);
    lines.push(`*Payment:* ${bill.paymentMode}`);
    lines.push("--------------------------------");
    lines.push("*Items:*");

    bill.items.forEach((item, idx) => {
      const amt = roundMoney(item.price * item.qty);
      lines.push(
        `${idx + 1}. ${item.name}\n   ${formatQty(item.qty)} ${item.unit} × ₹${Number(item.price).toFixed(2)} = *₹${amt.toFixed(2)}*`
      );
    });

    lines.push("--------------------------------");
    lines.push(`Subtotal: ₹${bill.subtotal.toFixed(2)}`);
    if (bill.discountAmount > 0) {
      lines.push(`Discount: -₹${bill.discountAmount.toFixed(2)}`);
    }
    lines.push(`*GRAND TOTAL: ₹${bill.grandTotal.toFixed(2)}*`);

    if (bill.dueAmount > 0) {
      lines.push(`Paid: ₹${bill.paidAmount.toFixed(2)}`);
      lines.push(`*DUE / BAAKI: ₹${bill.dueAmount.toFixed(2)}*`);
    }

    if (s.upi) {
      lines.push("");
      lines.push(`💳 *UPI ID:* ${s.upi}`);
    }
    if (bill.note) {
      lines.push(`📝 Note: ${bill.note}`);
    }
    lines.push("");
    lines.push(s.footerNote || "Thank you! Visit again 🙏");

    return lines.join("\n");
  }

  function formatPhoneForWhatsApp(rawPhone) {
    let digits = String(rawPhone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    const cc = String(state.settings.countryCode || "91").replace(/\D/g, "") || "91";
    if (digits.length === 10) {
      return `${cc}${digits}`;
    }
    return digits;
  }

  function openWhatsAppUrl(customerPhone, text) {
    const cleanPhone = formatPhoneForWhatsApp(customerPhone);
    const encoded = encodeURIComponent(text);
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function stripNonAsciiForPdf(str) {
    return String(str ?? "")
      .replace(/₹/g, "Rs.")
      .replace(/[^\x20-\x7E]/g, "")
      .trim();
  }

  function buildBillPdfData(bill) {
    const JsPdfCtor = window.jspdf && window.jspdf.jsPDF;
    if (!JsPdfCtor) {
      showToast("PDF generator load nahi hua.");
      return null;
    }

    const s = state.settings;
    const doc = new JsPdfCtor({ unit: "mm", format: "a4" });
    const pageW = 210;
    const margin = 14;
    const rightX = pageW - margin;
    let y = 16;

    // Shop Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(15, 118, 110);
    doc.text(stripNonAsciiForPdf(s.shopName || "My Dukan"), margin, y);
    y += 6;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(70, 70, 70);
    if (s.tagline) {
      doc.text(stripNonAsciiForPdf(s.tagline), margin, y);
      y += 4.5;
    }
    if (s.address) {
      const addrLines = doc.splitTextToSize(stripNonAsciiForPdf(s.address), 180);
      doc.text(addrLines, margin, y);
      y += addrLines.length * 4.5;
    }
    const shopMeta = [
      s.phone ? `Shop Ph: ${stripNonAsciiForPdf(s.phone)}` : "",
      s.gstin ? `GSTIN: ${stripNonAsciiForPdf(s.gstin)}` : "",
    ]
      .filter(Boolean)
      .join("   |   ");
    if (shopMeta) {
      doc.text(shopMeta, margin, y);
      y += 5;
    }

    doc.setDrawColor(200, 205, 200);
    doc.line(margin, y, rightX, y);
    y += 6;

    // Bill Info (Left) & Bill To Customer (Right)
    const metaStartY = y;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(25, 25, 25);
    doc.text(`Bill No: ${stripNonAsciiForPdf(bill.billNo)}`, margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(`Date: ${stripNonAsciiForPdf(formatDateTime(bill.createdAt))}`, margin, y);
    y += 5;
    doc.text(`Payment: ${stripNonAsciiForPdf(bill.paymentMode || "Cash")}`, margin, y);
    const leftEndY = y + 5;

    let cy = metaStartY;
    const custX = 112;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Bill To:", custX, cy);
    cy += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(stripNonAsciiForPdf(bill.customerName || "Walk-in Customer"), custX, cy);
    cy += 4.5;
    if (bill.customerPhone) {
      doc.text(`Mobile: ${stripNonAsciiForPdf(bill.customerPhone)}`, custX, cy);
      cy += 4.5;
    }
    if (bill.customerAddress) {
      const cAddr = doc.splitTextToSize(stripNonAsciiForPdf(bill.customerAddress), rightX - custX);
      doc.text(cAddr, custX, cy);
      cy += cAddr.length * 4.5;
    }

    y = Math.max(leftEndY, cy) + 4;

    // Table Header
    doc.setFillColor(230, 244, 241);
    doc.rect(margin, y, rightX - margin, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 70, 65);
    doc.text("#", margin + 2, y + 5.5);
    doc.text("Item", margin + 10, y + 5.5);
    doc.text("Qty", 126, y + 5.5, { align: "right" });
    doc.text("Rate (Rs.)", 158, y + 5.5, { align: "right" });
    doc.text("Amount (Rs.)", rightX - 2, y + 5.5, { align: "right" });
    y += 11;

    // Table Rows
    doc.setFont("helvetica", "normal");
    doc.setTextColor(25, 25, 25);
    bill.items.forEach((item, idx) => {
      const nameLines = doc.splitTextToSize(stripNonAsciiForPdf(item.name), 84);
      const rowHeight = Math.max(6.5, nameLines.length * 4.8 + 2);
      if (y + rowHeight > 265) {
        doc.addPage();
        y = 18;
      }

      const amt = roundMoney(item.price * item.qty);
      doc.text(String(idx + 1), margin + 2, y);
      doc.text(nameLines, margin + 10, y);
      doc.text(`${formatQty(item.qty)} ${stripNonAsciiForPdf(item.unit)}`, 126, y, { align: "right" });
      doc.text(Number(item.price).toFixed(2), 158, y, { align: "right" });
      doc.text(amt.toFixed(2), rightX - 2, y, { align: "right" });

      y += rowHeight;
      doc.setDrawColor(235, 235, 235);
      doc.line(margin, y - 2, rightX, y - 2);
    });

    y += 4;
    if (y > 248) {
      doc.addPage();
      y = 20;
    }

    // Totals
    const labelX = 135;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Subtotal:", labelX, y);
    doc.text(`Rs. ${bill.subtotal.toFixed(2)}`, rightX - 2, y, { align: "right" });
    y += 5.5;

    if (bill.discountAmount > 0) {
      doc.text("Discount:", labelX, y);
      doc.text(`-Rs. ${bill.discountAmount.toFixed(2)}`, rightX - 2, y, { align: "right" });
      y += 5.5;
    }

    doc.setDrawColor(80, 80, 80);
    doc.line(labelX, y - 1, rightX, y - 1);
    y += 5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("GRAND TOTAL:", labelX, y);
    doc.text(`Rs. ${bill.grandTotal.toFixed(2)}`, rightX - 2, y, { align: "right" });
    y += 6.5;

    if (bill.dueAmount > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("Paid Amount:", labelX, y);
      doc.text(`Rs. ${bill.paidAmount.toFixed(2)}`, rightX - 2, y, { align: "right" });
      y += 5.5;

      doc.setFont("helvetica", "bold");
      doc.setTextColor(185, 28, 28);
      doc.text("DUE / BAAKI:", labelX, y);
      doc.text(`Rs. ${bill.dueAmount.toFixed(2)}`, rightX - 2, y, { align: "right" });
      y += 6.5;
      doc.setTextColor(25, 25, 25);
    }

    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(70, 70, 70);
    if (s.upi) {
      doc.text(`UPI ID: ${stripNonAsciiForPdf(s.upi)}`, margin, y);
      y += 5;
    }
    if (bill.note) {
      doc.text(`Note: ${stripNonAsciiForPdf(bill.note)}`, margin, y);
      y += 5;
    }
    y += 4;
    doc.setFont("helvetica", "bold");
    doc.text(stripNonAsciiForPdf(s.footerNote) || "Thank you! Visit again.", pageW / 2, y, {
      align: "center",
    });

    const safeBillNo = String(bill.billNo || "Invoice").replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `Bill-${safeBillNo}.pdf`;
    const base64 = doc.output("datauristring");
    return { doc, filename, base64 };
  }

  function sendBillPdfOnWhatsApp(bill) {
    if (!bill.items || bill.items.length === 0) {
      showToast("Please add at least 1 item to the bill first.");
      return;
    }
    const pdfData = buildBillPdfData(bill);
    if (!pdfData) return;

    const customerPhone = formatPhoneForWhatsApp(bill.customerPhone);
    if (!customerPhone) {
      showToast("Customer WhatsApp No. nahi dala — WhatsApp me contact select karein.");
    }

    const caption = `${state.settings.shopName || "Dukan"} - Bill ${bill.billNo} (Total: ₹${bill.grandTotal.toFixed(2)})`;

    if (window.AndroidNative && typeof window.AndroidNative.sharePdfToWhatsApp === "function") {
      const ok = window.AndroidNative.sharePdfToWhatsApp(
        pdfData.filename,
        pdfData.base64,
        customerPhone,
        caption
      );
      if (!ok) {
        showToast("WhatsApp open karne me problem aayi.");
      }
      return;
    }

    // Browser fallback: download PDF + open customer's WhatsApp chat
    pdfData.doc.save(pdfData.filename);
    showToast("PDF download ho gaya — WhatsApp chat me attach karein!");
    openWhatsAppUrl(bill.customerPhone, generateWhatsAppMessage(bill));
  }

  function downloadOrShareBillPdf(bill) {
    if (!bill.items || bill.items.length === 0) {
      showToast("Please add at least 1 item to the bill first.");
      return;
    }
    const pdfData = buildBillPdfData(bill);
    if (!pdfData) return;

    if (window.AndroidNative && typeof window.AndroidNative.shareOrDownloadPdf === "function") {
      window.AndroidNative.shareOrDownloadPdf(pdfData.filename, pdfData.base64);
      return;
    }

    pdfData.doc.save(pdfData.filename);
    showToast(`Downloaded ${pdfData.filename}`);
  }

  function printBillDocument(bill) {
    if (window.AndroidNative && typeof window.AndroidNative.printCurrentPage === "function") {
      window.AndroidNative.printCurrentPage(`Bill-${bill.billNo || "Dukan"}`);
      return;
    }
    window.print();
  }

  // ==================== KHATA BOOK LOGIC ====================
  function getCustomerKey(name, phone) {
    const cleanPhone = String(phone || "").replace(/\D/g, "");
    if (cleanPhone.length >= 10) {
      return `p:${cleanPhone.slice(-10)}`;
    }
    return `n:${String(name || "walkin").trim().toLowerCase()}`;
  }

  function getCustomerDueBalance(customer) {
    return roundMoney(
      (customer.entries || []).reduce((sum, e) => {
        const amt = Number(e.amount) || 0;
        return e.type === "payment" ? sum - amt : sum + amt;
      }, 0)
    );
  }

  function upsertKhataCustomer({ name, phone, address }) {
    const key = getCustomerKey(name, phone);
    let customer = state.khata.find((c) => c.key === key);
    if (!customer) {
      customer = {
        id: `kh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        key,
        name: name || phone || "Customer",
        phone: phone || "",
        address: address || "",
        entries: [],
      };
      state.khata.unshift(customer);
    } else {
      if (name) customer.name = name;
      if (phone) customer.phone = phone;
      if (address) customer.address = address;
    }
    return customer;
  }

  function syncBillWithKhata(bill) {
    // Remove previous entry linked to this bill ID (handles edits cleanly)
    state.khata.forEach((cust) => {
      cust.entries = (cust.entries || []).filter((e) => e.billId !== bill.id);
    });

    if (bill.dueAmount > 0) {
      const cust = upsertKhataCustomer({
        name: bill.customerName || "Walk-in Customer",
        phone: bill.customerPhone,
        address: bill.customerAddress,
      });
      cust.entries.unshift({
        id: `ent_${Date.now()}`,
        type: "bill",
        amount: bill.dueAmount,
        billId: bill.id,
        billNo: bill.billNo,
        date: bill.createdAt,
        note: `Bill ${bill.billNo} (Total ₹${bill.grandTotal.toFixed(2)}, Paid ₹${bill.paidAmount.toFixed(2)})`,
      });
    }

    saveToStorage(STORAGE_KEYS.khata, state.khata);
    renderKhata();
  }

  function renderKhata() {
    let totalDue = 0;
    let dueCustomerCount = 0;

    state.khata.forEach((cust) => {
      const bal = getCustomerDueBalance(cust);
      if (bal > 0) {
        totalDue = roundMoney(totalDue + bal);
        dueCustomerCount += 1;
      }
    });

    $("khataTotalDue").textContent = formatCurrency(totalDue);
    $("khataDueCount").textContent = String(dueCustomerCount);
    $("drawerDueCount").textContent = String(dueCustomerCount);

    // Update datalist autocomplete for billing customerName
    $("khataCustomerSuggestions").innerHTML = state.khata
      .map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.phone || "")}</option>`)
      .join("");

    const query = $("khataSearch").value.trim().toLowerCase();
    const filterMode = $("khataFilterSelect").value;

    const filtered = state.khata
      .map((cust) => ({ cust, balance: getCustomerDueBalance(cust) }))
      .filter(({ cust, balance }) => {
        if (filterMode === "due" && balance <= 0) return false;
        if (!query) return true;
        return (
          (cust.name || "").toLowerCase().includes(query) ||
          (cust.phone || "").toLowerCase().includes(query) ||
          (cust.address || "").toLowerCase().includes(query)
        );
      })
      .sort((a, b) => b.balance - a.balance);

    const list = $("khataList");
    const emptyEl = $("emptyKhataState");

    if (filtered.length === 0) {
      list.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");

    list.innerHTML = filtered
      .map(({ cust, balance }) => {
        const isSettled = balance <= 0;
        const ledgerHtml = (cust.entries || [])
          .slice(0, 15)
          .map((e) => {
            const isPay = e.type === "payment";
            return `
              <div class="ledger-row">
                <div>
                  <div>${escapeHtml(e.note || (isPay ? "Payment Received" : "Udhar"))}</div>
                  <div class="muted">${escapeHtml(formatDateTime(e.date))}</div>
                </div>
                <div class="${isPay ? "ledger-amt-paid" : "ledger-amt-due"}">
                  ${isPay ? "-" : "+"}₹${Number(e.amount).toFixed(2)}
                </div>
              </div>
            `;
          })
          .join("");

        return `
          <div class="khata-card" data-khata-id="${escapeHtml(cust.id)}">
            <div class="khata-card-top">
              <div>
                <strong>${escapeHtml(cust.name)}</strong>
                ${cust.phone ? `<div class="muted">📞 ${escapeHtml(cust.phone)}</div>` : ""}
                ${cust.address ? `<div class="muted">📍 ${escapeHtml(cust.address)}</div>` : ""}
              </div>
              <span class="due-pill ${isSettled ? "settled" : ""}">
                ${isSettled ? "Settled ₹0" : `Due ${formatCurrency(balance)}`}
              </span>
            </div>

            <div class="khata-actions">
              <button type="button" class="btn btn-primary btn-sm" data-action="toggle-pay">
                💰 Paisa Jama
              </button>
              <button type="button" class="btn btn-whatsapp btn-sm" style="width:auto;" data-action="wa-remind">
                💬 Reminder
              </button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="toggle-ledger">
                📋 History (${(cust.entries || []).length})
              </button>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-action="del-khata">
                Del
              </button>
            </div>

            <form class="khata-pay-box hidden" data-pay-form>
              <input type="number" min="1" step="0.01" placeholder="Amount ₹" required inputmode="decimal" />
              <input type="text" placeholder="Note (e.g. Cash / UPI)" />
              <button type="submit" class="btn btn-primary btn-sm">Save Jama</button>
            </form>

            <div class="khata-ledger hidden" data-ledger-box>
              ${ledgerHtml || `<div class="muted">No entries yet.</div>`}
            </div>
          </div>
        `;
      })
      .join("");
  }

  function sendKhataReminder(cust, balance) {
    const s = state.settings;
    const lines = [
      `Namaste *${cust.name}*,`,
      ``,
      `*${s.shopName || "My Dukan"}* me aapka kul baaki (due) paisa *₹${balance.toFixed(2)}* hai.`,
    ];
    if (s.upi) {
      lines.push(`Aap UPI se payment kar sakte hain: *${s.upi}*`);
    }
    if (s.phone) {
      lines.push(`Contact: ${s.phone}`);
    }
    lines.push(``);
    lines.push(`Dhanyawad 🙏`);

    openWhatsAppUrl(cust.phone, lines.join("\n"));
  }

  // ==================== SAVE BILL & HISTORY ====================
  function saveBillToHistory(bill) {
    const existingIndex = state.bills.findIndex((b) => b.id === bill.id);
    if (existingIndex >= 0) {
      state.bills[existingIndex] = bill;
    } else {
      state.bills.unshift(bill);
      state.currentBillId = bill.id;
      const expectedNo = formatBillNumber(state.settings.billPrefix, state.settings.nextBillNo);
      if (bill.billNo === expectedNo) {
        state.settings.nextBillNo = (Number(state.settings.nextBillNo) || 1) + 1;
        saveToStorage(STORAGE_KEYS.settings, state.settings);
        renderShopDetails();
      }
    }
    saveToStorage(STORAGE_KEYS.bills, state.bills);
    syncBillWithKhata(bill);
    renderHistory();
  }

  function sendBillOnWhatsApp(bill) {
    if (!bill.items || bill.items.length === 0) {
      showToast("Please add at least 1 item to the bill first.");
      return;
    }
    const text = generateWhatsAppMessage(bill);
    openWhatsAppUrl(bill.customerPhone, text);
  }

  // ==================== SETTINGS: ITEMS CATALOG ====================
  function renderSettingsItems() {
    const query = $("settingsItemSearch").value.trim().toLowerCase();
    const filtered = state.items.filter(
      (item) =>
        !query ||
        item.name.toLowerCase().includes(query) ||
        (item.category || "").toLowerCase().includes(query)
    );

    $("catalogCountLabel").textContent = `${state.items.length} item${state.items.length === 1 ? "" : "s"}`;
    const tbody = $("settingsItemsBody");

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="center muted" style="padding: 1rem;">No items found. Add items using the form above.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (item) => `
        <tr data-item-id="${escapeHtml(item.id)}">
          <td>
            <strong>${escapeHtml(item.name)}</strong>
            <div class="muted">per ${escapeHtml(item.unit)}</div>
          </td>
          <td>${escapeHtml(item.category || "-")}</td>
          <td class="num"><strong>₹${Number(item.price).toFixed(2)}</strong></td>
          <td class="center">
            <button type="button" class="btn btn-ghost btn-sm" data-action="edit">Edit</button>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete">Del</button>
          </td>
        </tr>
      `
      )
      .join("");
  }

  function resetItemForm() {
    $("editItemId").value = "";
    $("itemNameInput").value = "";
    $("itemCategoryInput").value = "";
    $("itemPriceInput").value = "";
    $("itemUnitInput").value = "case";
    $("itemSubmitBtn").textContent = "+ Add Item";
    $("cancelItemEditBtn").classList.add("hidden");
  }

  // ==================== BILL HISTORY ====================
  function renderHistory() {
    $("historyCount").textContent = String(state.bills.length);
    const query = $("historySearch").value.trim().toLowerCase();
    const filtered = state.bills.filter((b) => {
      if (!query) return true;
      return (
        (b.billNo || "").toLowerCase().includes(query) ||
        (b.customerName || "").toLowerCase().includes(query) ||
        (b.customerPhone || "").toLowerCase().includes(query) ||
        (b.customerAddress || "").toLowerCase().includes(query)
      );
    });

    const list = $("historyList");
    const emptyEl = $("emptyHistoryState");

    if (state.bills.length === 0) {
      list.innerHTML = "";
      emptyEl.classList.remove("hidden");
      return;
    }

    emptyEl.classList.add("hidden");

    if (filtered.length === 0) {
      list.innerHTML = `<div class="muted">No matching bills found.</div>`;
      return;
    }

    list.innerHTML = filtered
      .map((bill) => {
        const due = Number(bill.dueAmount) || 0;
        return `
        <div class="history-card" data-bill-id="${escapeHtml(bill.id)}">
          <div class="history-top">
            <div>
              <strong>${escapeHtml(bill.billNo)}</strong>
              <div class="muted">${escapeHtml(formatDateTime(bill.createdAt))}</div>
            </div>
            <div class="history-total">
              ${formatCurrency(bill.grandTotal)}
              ${due > 0 ? `<div class="muted" style="color:var(--danger);font-size:0.78rem;">Due: ${formatCurrency(due)}</div>` : ""}
            </div>
          </div>
          <div class="muted">
            ${bill.customerName ? `Customer: <strong>${escapeHtml(bill.customerName)}</strong>` : "Walk-in Customer"}
            ${bill.customerPhone ? ` • ${escapeHtml(bill.customerPhone)}` : ""}
            ${bill.customerAddress ? ` • ${escapeHtml(bill.customerAddress)}` : ""}
          </div>
          <div class="muted">
            ${bill.items.length} item${bill.items.length === 1 ? "" : "s"} • ${escapeHtml(bill.paymentMode || "Cash")}
          </div>
          <div class="history-actions">
            <button type="button" class="btn btn-whatsapp btn-sm" style="width:auto;" data-action="wa-pdf">
              📄 PDF WA
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="wa">
              💬 Text WA
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="pdf">
              📥 PDF
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="load">
              Open
            </button>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete">
              Del
            </button>
          </div>
        </div>
      `;
      })
      .join("");
  }

  function loadBillIntoBilling(bill) {
    state.currentBillId = bill.id;
    state.currentBillNumber = bill.billNo;
    state.currentBillCreatedAt = bill.createdAt;
    state.cart = bill.items.map((item) => ({ ...item }));

    $("customerName").value = bill.customerName || "";
    $("customerAddress").value = bill.customerAddress || "";
    $("customerPhone").value = bill.customerPhone || "";
    $("discountInput").value = bill.rawDiscount || 0;
    $("discountType").value = bill.discountType || "flat";
    $("paymentModeSelect").value = bill.paymentMode || "Cash";
    $("paidAmountInput").value = bill.paidAmount !== undefined ? bill.paidAmount : "";
    $("billNotesInput").value = bill.note || "";

    renderCartAndReceipt();
    switchTab("billing");
    showToast(`Loaded ${bill.billNo}`);
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // 3-line left drawer controls
    $("menuToggleBtn").addEventListener("click", openDrawer);
    $("drawerCloseBtn").addEventListener("click", closeDrawer);
    $("drawerBackdrop").addEventListener("click", closeDrawer);

    document.querySelectorAll(".drawer-link").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Dukan Login / Logout controls in top-right corner
    $("logoutBtn").addEventListener("click", () => {
      state.auth.isLoggedIn = false;
      saveToStorage(STORAGE_KEYS.auth, state.auth);
      renderAuthUI();
      showToast("Logged out successfully");
    });

    $("loginOpenBtn").addEventListener("click", () => {
      $("loginUsernameInput").focus();
    });

    $("loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const enteredUser = $("loginUsernameInput").value.trim();
      const enteredPin = $("loginPinInput").value.trim();
      const validUser = (state.auth.username || "Owner").trim().toLowerCase();
      const validPin = String(state.auth.pin || "1234");

      const userMatches =
        enteredUser.toLowerCase() === validUser ||
        (state.settings.phone && enteredUser === state.settings.phone.trim());

      if (userMatches && enteredPin === validPin) {
        state.auth.isLoggedIn = true;
        saveToStorage(STORAGE_KEYS.auth, state.auth);
        renderAuthUI();
        showToast(`Welcome back, ${state.auth.username || "Owner"}!`);
      } else {
        $("loginErrorMsg").classList.remove("hidden");
        $("loginPinInput").value = "";
        $("loginPinInput").focus();
      }
    });

    $("goToItemsSettingsBtn").addEventListener("click", () => switchTab("item-settings"));
    $("emptyGoSettingsBtn").addEventListener("click", () => switchTab("item-settings"));

    // Auto-fill customer phone/address when picking existing Khata customer name
    $("customerName").addEventListener("change", () => {
      const val = $("customerName").value.trim().toLowerCase();
      if (!val) return;
      const match = state.khata.find((c) => (c.name || "").trim().toLowerCase() === val);
      if (match) {
        if (!$("customerPhone").value.trim() && match.phone) $("customerPhone").value = match.phone;
        if (!$("customerAddress").value.trim() && match.address) $("customerAddress").value = match.address;
        renderCartAndReceipt();
      }
    });

    // Simple Item Dropdown + Rate + Qty + Add
    $("billingDropdownSelect").addEventListener("change", (e) => {
      const item = state.items.find((i) => i.id === e.target.value);
      if (item) {
        $("pickerRateInput").value = item.price;
        $("pickerQtyInput").value = "1";
      } else {
        $("pickerRateInput").value = "";
      }
    });

    $("selectItemForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const itemId = $("billingDropdownSelect").value;
      const item = state.items.find((i) => i.id === itemId);
      if (!item) {
        showToast("Pehle dropdown se koi item select karein.");
        $("billingDropdownSelect").focus();
        return;
      }
      const rateVal = $("pickerRateInput").value;
      const price = rateVal !== "" ? Math.max(0, Number(rateVal) || 0) : item.price;
      const qty = Math.max(0.01, Number($("pickerQtyInput").value) || 1);

      addItemToCart({ ...item, price }, qty);
      $("billingDropdownSelect").value = "";
      $("pickerRateInput").value = "";
      $("pickerQtyInput").value = "1";
    });

    // Custom ad-hoc item
    $("addCustomItemToggleBtn").addEventListener("click", () => {
      $("customItemForm").classList.toggle("hidden");
      if (!$("customItemForm").classList.contains("hidden")) {
        $("customItemName").focus();
      }
    });

    $("customItemForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("customItemName").value.trim();
      const price = Number($("customItemPrice").value);
      const qty = Number($("customItemQty").value) || 1;
      const unit = $("customItemUnit").value.trim() || "case";
      if (!name || Number.isNaN(price) || price < 0) return;
      addItemToCart({ id: null, name, price, unit }, qty);
      $("customItemForm").reset();
      $("customItemQty").value = "1";
      $("customItemUnit").value = "case";
      $("customItemForm").classList.add("hidden");
      showToast(`Added ${name}`);
    });

    // Cart table interactions
    $("cartTableBody").addEventListener("click", (e) => {
      const row = e.target.closest("tr[data-line-id]");
      if (!row) return;
      const lineId = row.dataset.lineId;
      const line = state.cart.find((c) => c.lineId === lineId);
      if (!line) return;

      const action = e.target.dataset.action;
      if (action === "inc") {
        updateCartLine(lineId, { qty: Number(line.qty) + 1 });
      } else if (action === "dec") {
        updateCartLine(lineId, { qty: Number(line.qty) - 1 });
      } else if (action === "remove") {
        removeCartLine(lineId);
      }
    });

    $("cartTableBody").addEventListener("change", (e) => {
      const row = e.target.closest("tr[data-line-id]");
      if (!row) return;
      const lineId = row.dataset.lineId;
      const action = e.target.dataset.action;
      if (action === "qty") {
        updateCartLine(lineId, { qty: e.target.value });
      } else if (action === "rate") {
        updateCartLine(lineId, { price: e.target.value });
      }
    });

    // Payment mode switching auto-sets paid input sensibly
    $("paymentModeSelect").addEventListener("change", () => {
      if ($("paymentModeSelect").value === "Credit / Udhar") {
        $("paidAmountInput").value = "0";
      } else {
        $("paidAmountInput").value = "";
      }
      renderCartAndReceipt();
    });

    // Billing metadata inputs -> live update receipt
    [
      "customerName",
      "customerAddress",
      "customerPhone",
      "paidAmountInput",
      "discountInput",
      "discountType",
      "billNotesInput",
    ].forEach((id) => {
      $(id).addEventListener("input", renderCartAndReceipt);
      $(id).addEventListener("change", renderCartAndReceipt);
    });

    $("clearBillBtn").addEventListener("click", () => {
      if (state.cart.length === 0) return;
      if (confirm("Clear all items from the current bill?")) {
        state.cart = [];
        renderCartAndReceipt();
      }
    });

    $("newBillBtn").addEventListener("click", () => {
      state.lastSubmittedBill = null;
      resetCurrentBill();
      showToast("Ready for new bill");
    });

    // Submit Bill -> Save immediately & open WhatsApp / Print modal
    $("submitBillBtn").addEventListener("click", () => {
      if (state.cart.length === 0) {
        showToast("Pehle kam se kam 1 item add karein.");
        return;
      }
      const bill = buildCurrentBillObject();
      if (bill.dueAmount > 0 && !bill.customerName && !bill.customerPhone) {
        showToast("Udhar bill ke liye Customer Name ya Mobile No. dalein.");
        $("customerName").focus();
        return;
      }

      saveBillToHistory(bill);
      state.lastSubmittedBill = bill;

      $("submittedSubtitle").textContent = `Bill No: ${bill.billNo}`;
      $("submittedCustomer").textContent = bill.customerName || bill.customerPhone || "Walk-in Customer";
      $("submittedTotal").textContent = formatCurrency(bill.grandTotal);

      const hasDue = bill.dueAmount > 0;
      $("submittedDueRow").classList.toggle("hidden", !hasDue);
      $("submittedDueAmt").textContent = formatCurrency(bill.dueAmount);

      $("billSubmittedModal").classList.remove("hidden");
    });

    $("closeSubmitModalBtn").addEventListener("click", () => {
      $("billSubmittedModal").classList.add("hidden");
    });

    $("modalNewBillBtn").addEventListener("click", () => {
      $("billSubmittedModal").classList.add("hidden");
      state.lastSubmittedBill = null;
      resetCurrentBill();
      showToast("Ready for new bill");
    });

    $("sendWhatsappPdfBtn").addEventListener("click", () => {
      const bill = state.lastSubmittedBill || buildCurrentBillObject();
      if (!bill.items || bill.items.length === 0) {
        showToast("Add items before sending on WhatsApp.");
        return;
      }
      sendBillPdfOnWhatsApp(bill);
    });

    $("sendWhatsappBtn").addEventListener("click", () => {
      const bill = state.lastSubmittedBill || buildCurrentBillObject();
      if (!bill.items || bill.items.length === 0) {
        showToast("Add items before sending on WhatsApp.");
        return;
      }
      sendBillOnWhatsApp(bill);
    });

    $("downloadPdfBtn").addEventListener("click", () => {
      const bill = state.lastSubmittedBill || buildCurrentBillObject();
      if (!bill.items || bill.items.length === 0) {
        showToast("Add items before saving PDF.");
        return;
      }
      downloadOrShareBillPdf(bill);
    });

    $("printBillBtn").addEventListener("click", () => {
      const bill = state.lastSubmittedBill || buildCurrentBillObject();
      if (!bill.items || bill.items.length === 0) {
        showToast("Add items before printing.");
        return;
      }
      printBillDocument(bill);
    });

    $("copyBillTextBtn").addEventListener("click", async () => {
      const bill = state.lastSubmittedBill || buildCurrentBillObject();
      if (!bill.items || bill.items.length === 0) {
        showToast("Bill is empty.");
        return;
      }
      const text = generateWhatsAppMessage(bill);
      try {
        await navigator.clipboard.writeText(text);
        showToast("Bill text copied!");
      } catch {
        showToast("Copy failed — use WhatsApp button directly.");
      }
    });

    // ==================== KHATA EVENTS ====================
    $("toggleManualKhataBtn").addEventListener("click", () => {
      $("manualKhataForm").classList.toggle("hidden");
    });

    $("cancelManualKhataBtn").addEventListener("click", () => {
      $("manualKhataForm").classList.add("hidden");
      $("manualKhataForm").reset();
    });

    $("manualKhataForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("khataEntryName").value.trim();
      const phone = $("khataEntryPhone").value.trim();
      const address = $("khataEntryAddress").value.trim();
      const type = $("khataEntryType").value;
      const amount = roundMoney(Number($("khataEntryAmount").value));
      const note = $("khataEntryNote").value.trim();

      if (!name || Number.isNaN(amount) || amount <= 0) return;

      const cust = upsertKhataCustomer({ name, phone, address });
      cust.entries.unshift({
        id: `ent_${Date.now()}`,
        type: type === "payment" ? "payment" : "due",
        amount,
        date: new Date().toISOString(),
        note: note || (type === "payment" ? "Payment Received" : "Manual Udhar"),
      });

      saveToStorage(STORAGE_KEYS.khata, state.khata);
      renderKhata();
      $("manualKhataForm").reset();
      $("manualKhataForm").classList.add("hidden");
      showToast(type === "payment" ? "Payment jama ho gaya!" : "Udhar entry save ho gayi!");
    });

    $("khataSearch").addEventListener("input", renderKhata);
    $("khataFilterSelect").addEventListener("change", renderKhata);

    $("khataList").addEventListener("click", (e) => {
      const card = e.target.closest(".khata-card[data-khata-id]");
      if (!card) return;
      const khataId = card.dataset.khataId;
      const cust = state.khata.find((c) => c.id === khataId);
      if (!cust) return;

      const action = e.target.dataset.action;
      if (action === "toggle-pay") {
        const payForm = card.querySelector("[data-pay-form]");
        payForm.classList.toggle("hidden");
        if (!payForm.classList.contains("hidden")) {
          payForm.querySelector("input[type='number']").focus();
        }
      } else if (action === "toggle-ledger") {
        card.querySelector("[data-ledger-box]").classList.toggle("hidden");
      } else if (action === "wa-remind") {
        const bal = getCustomerDueBalance(cust);
        if (bal <= 0) {
          showToast("Is customer ka koi paisa due nahi hai.");
          return;
        }
        sendKhataReminder(cust, bal);
      } else if (action === "del-khata") {
        if (confirm(`Delete Khata record of "${cust.name}"?`)) {
          state.khata = state.khata.filter((c) => c.id !== khataId);
          saveToStorage(STORAGE_KEYS.khata, state.khata);
          renderKhata();
          showToast("Khata deleted");
        }
      }
    });

    $("khataList").addEventListener("submit", (e) => {
      const payForm = e.target.closest("[data-pay-form]");
      if (!payForm) return;
      e.preventDefault();
      const card = payForm.closest(".khata-card[data-khata-id]");
      const cust = state.khata.find((c) => c.id === card?.dataset.khataId);
      if (!cust) return;

      const amtInput = payForm.querySelector("input[type='number']");
      const noteInput = payForm.querySelector("input[type='text']");
      const amount = roundMoney(Number(amtInput.value));
      if (Number.isNaN(amount) || amount <= 0) return;

      cust.entries.unshift({
        id: `ent_${Date.now()}`,
        type: "payment",
        amount,
        date: new Date().toISOString(),
        note: noteInput.value.trim() || "Payment Received",
      });

      saveToStorage(STORAGE_KEYS.khata, state.khata);
      renderKhata();
      showToast(`₹${amount.toFixed(2)} jama ho gaya!`);
    });

    // ==================== SETTINGS: SHOP DETAILS ====================
    $("shopSettingsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.settings = {
        shopName: $("settingShopName").value.trim() || "My Dukan",
        tagline: $("settingTagline").value.trim(),
        address: $("settingAddress").value.trim(),
        phone: $("settingPhone").value.trim(),
        countryCode: $("settingCountryCode").value.trim() || "91",
        gstin: $("settingGstin").value.trim().toUpperCase(),
        upi: $("settingUpi").value.trim(),
        billPrefix: $("settingBillPrefix").value.trim() || "INV-",
        nextBillNo: Math.max(1, parseInt($("settingNextBillNo").value, 10) || 1),
        footerNote: $("settingFooterNote").value.trim() || "Thank you! Visit again 🙏",
      };
      saveToStorage(STORAGE_KEYS.settings, state.settings);

      const newLoginUser = $("settingLoginUser").value.trim() || "Owner";
      const newLoginPin = $("settingLoginPin").value.trim() || "1234";
      state.auth.username = newLoginUser;
      state.auth.pin = newLoginPin;
      saveToStorage(STORAGE_KEYS.auth, state.auth);

      if (!state.currentBillId) {
        state.currentBillNumber = formatBillNumber(state.settings.billPrefix, state.settings.nextBillNo);
      }
      renderShopDetails();
      renderAuthUI();
      renderCartAndReceipt();
      showToast("Shop details saved!");
    });

    // ==================== SETTINGS: ITEMS CATALOG ====================
    $("itemForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = $("editItemId").value;
      const name = $("itemNameInput").value.trim();
      const category = $("itemCategoryInput").value.trim() || "General";
      const price = roundMoney(Number($("itemPriceInput").value));
      const unit = $("itemUnitInput").value;

      if (!name || Number.isNaN(price) || price < 0) return;

      if (editId) {
        const idx = state.items.findIndex((i) => i.id === editId);
        if (idx >= 0) {
          state.items[idx] = { ...state.items[idx], name, category, price, unit };
          showToast(`Updated "${name}"`);
        }
      } else {
        state.items.unshift({
          id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          category,
          price,
          unit,
        });
        showToast(`Added "${name}"`);
      }

      saveToStorage(STORAGE_KEYS.items, state.items);
      resetItemForm();
      renderSettingsItems();
      renderBillingCatalog();
    });

    $("cancelItemEditBtn").addEventListener("click", resetItemForm);
    $("settingsItemSearch").addEventListener("input", renderSettingsItems);

    $("settingsItemsBody").addEventListener("click", (e) => {
      const row = e.target.closest("tr[data-item-id]");
      if (!row) return;
      const itemId = row.dataset.itemId;
      const item = state.items.find((i) => i.id === itemId);
      if (!item) return;

      const action = e.target.dataset.action;
      if (action === "edit") {
        $("editItemId").value = item.id;
        $("itemNameInput").value = item.name;
        $("itemCategoryInput").value = item.category || "";
        $("itemPriceInput").value = item.price;
        $("itemUnitInput").value = item.unit || "case";
        $("itemSubmitBtn").textContent = "Update Item";
        $("cancelItemEditBtn").classList.remove("hidden");
        $("itemNameInput").focus();
      } else if (action === "delete") {
        if (confirm(`Delete "${item.name}" from catalog?`)) {
          state.items = state.items.filter((i) => i.id !== itemId);
          saveToStorage(STORAGE_KEYS.items, state.items);
          renderSettingsItems();
          renderBillingCatalog();
          showToast("Item deleted");
        }
      }
    });

    // ==================== BACKUP EXPORT / IMPORT / RESET ====================
    $("exportDataBtn").addEventListener("click", () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        settings: state.settings,
        items: state.items,
        bills: state.bills,
        khata: state.khata,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dukan-bill-khata-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Backup downloaded!");
    });

    $("importDataInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data.settings) {
          state.settings = { ...DEFAULT_SETTINGS, ...data.settings };
          saveToStorage(STORAGE_KEYS.settings, state.settings);
        }
        if (Array.isArray(data.items)) {
          state.items = data.items;
          saveToStorage(STORAGE_KEYS.items, state.items);
        }
        if (Array.isArray(data.bills)) {
          state.bills = data.bills;
          saveToStorage(STORAGE_KEYS.bills, state.bills);
        }
        if (Array.isArray(data.khata)) {
          state.khata = data.khata;
          saveToStorage(STORAGE_KEYS.khata, state.khata);
        }
        renderShopDetails();
        renderSettingsItems();
        renderBillingCatalog();
        renderHistory();
        renderKhata();
        renderCartAndReceipt();
        showToast("Backup restored successfully!");
      } catch {
        showToast("Invalid backup JSON file.");
      }
      e.target.value = "";
    });

    $("resetSampleBtn").addEventListener("click", () => {
      if (!confirm("Reset shop settings and items back to default Campa distributor sample data?")) {
        return;
      }
      state.settings = structuredClone(DEFAULT_SETTINGS);
      state.items = structuredClone(DEFAULT_ITEMS);
      saveToStorage(STORAGE_KEYS.settings, state.settings);
      saveToStorage(STORAGE_KEYS.items, state.items);
      renderShopDetails();
      renderSettingsItems();
      renderBillingCatalog();
      resetCurrentBill();
      showToast("Sample data restored!");
    });

    // ==================== HISTORY EVENTS ====================
    $("historySearch").addEventListener("input", renderHistory);

    $("clearHistoryBtn").addEventListener("click", () => {
      if (state.bills.length === 0) return;
      if (confirm("Delete ALL saved bill history? This cannot be undone.")) {
        state.bills = [];
        saveToStorage(STORAGE_KEYS.bills, state.bills);
        renderHistory();
        showToast("History cleared");
      }
    });

    $("historyList").addEventListener("click", (e) => {
      const card = e.target.closest(".history-card[data-bill-id]");
      if (!card) return;
      const billId = card.dataset.billId;
      const bill = state.bills.find((b) => b.id === billId);
      if (!bill) return;

      const action = e.target.dataset.action;
      if (action === "wa-pdf") {
        sendBillPdfOnWhatsApp(bill);
      } else if (action === "wa") {
        sendBillOnWhatsApp(bill);
      } else if (action === "pdf") {
        downloadOrShareBillPdf(bill);
      } else if (action === "load") {
        loadBillIntoBilling(bill);
      } else if (action === "delete") {
        if (confirm(`Delete bill ${bill.billNo}?`)) {
          state.bills = state.bills.filter((b) => b.id !== billId);
          saveToStorage(STORAGE_KEYS.bills, state.bills);
          renderHistory();
          showToast("Bill deleted");
        }
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    if (!localStorage.getItem(STORAGE_KEYS.settings)) {
      saveToStorage(STORAGE_KEYS.settings, state.settings);
    }
    if (!localStorage.getItem(STORAGE_KEYS.items)) {
      saveToStorage(STORAGE_KEYS.items, state.items);
    }
    if (!localStorage.getItem(STORAGE_KEYS.auth)) {
      saveToStorage(STORAGE_KEYS.auth, state.auth);
    }

    state.currentBillNumber = formatBillNumber(state.settings.billPrefix, state.settings.nextBillNo);
    state.currentBillCreatedAt = new Date().toISOString();

    bindEvents();
    renderShopDetails();
    renderSettingsItems();
    renderBillingCatalog();
    renderCartAndReceipt();
    renderHistory();
    renderKhata();
    renderAuthUI();
  }

  init();
})();
