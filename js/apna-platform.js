/**
 * Apna Driver - Advanced Core Platform Engine
 * Handles:
 * - Dynamic Pricing & Fare Calculator
 * - Direct 1-Click NPCI UPI Payments & Dynamic QR Code Generation
 * - Booking Engine & Local/Cloud Storage Sync
 * - Driver Management & Dispatch Engine
 * - WhatsApp Automation Links
 */

(function (window) {
  "use strict";

  const ApnaConfig = {
    businessName: "Apna Driver",
    phone: "+91 8815384423",
    cleanPhone: "8815384423",
    whatsappNumber: "918815384423",
    upiId: "8815384423@ybl",
    payeeName: "Apna Driver",
    defaultAdvanceAmount: 99,
    googleScriptUrl: "https://script.google.com/macros/s/AKfycbyntdAxAPsMFXwoS6EPzMprXGPT9JY74yQMA7uKz7NQj_sx_E4RslkDRWOY_mwPwJgkAg/exec",
    plans: {
      "3hr_city": {
        id: "3hr_city",
        name: "3 Hours City",
        hours: 3,
        basePrice: 399,
        badge: "Most Popular",
        desc: "3 hours of dedicated city service."
      },
      "6hr_city": {
        id: "6hr_city",
        name: "6 Hours City",
        hours: 6,
        basePrice: 649,
        badge: "City Package",
        desc: "6 hours of dedicated city service."
      },
      "9hr_city": {
        id: "9hr_city",
        name: "9 Hours City",
        hours: 9,
        basePrice: 949,
        badge: "City Package",
        desc: "9 hours of dedicated city service."
      },
      "12hr_city": {
        id: "12hr_city",
        name: "12 Hours City",
        hours: 12,
        basePrice: 1199,
        badge: "City Pro",
        desc: "12 hours of dedicated city service."
      },
      "daily_rate": {
        id: "daily_rate",
        name: "Daily Rate",
        hours: 12,
        basePrice: 1299,
        badge: "Daily",
        desc: "12-hour daily driver service."
      },
      "full_day": {
        id: "full_day",
        name: "Full Day",
        hours: 15,
        basePrice: 2000,
        badge: "Full Day",
        desc: "15-hour full-day driver service."
      },
      "pickup_drop": {
        id: "pickup_drop",
        name: "Pickup & Drop (One-Way)",
        hours: 0,
        basePrice: 0,
        badge: "Transfer",
        desc: "One-way fare calculated from road distance."
      }
    },
    transmissions: {
      manual: { id: "manual", name: "Manual Transmission", surcharge: 0 },
      automatic: { id: "automatic", name: "Automatic Transmission", surcharge: 50 },
      luxury: { id: "luxury", name: "Luxury / SUV / 4x4", surcharge: 150 }
    },
    pickupDrop: {
      minimumBooking: 699,
      firstSlabKm: 100,
      firstSlabRate: 10,
      secondSlabKm: 200,
      secondSlabRate: 7,
      aboveSecondSlabRate: 5
    },
    overtime: {
      dayRate: 119,
      nightRate: 200
    },
    cancellationFee: 49,
    additionalCharges: {
      driverFood: "Customer responsibility",
      tollTax: "Paid separately",
      parking: "Paid separately"
    },
    protection: {
      proposedFee: 200,
      maximumEligible: 5000,
      subjectToApproval: true,
      feeCollected: false
    }
  };

  const Storage = {
    _bookings: [],
    _drivers: [],
    _ready: false,

    getBookings: function () {
      return this._bookings.slice();
    },

    saveBooking: function (booking) {
      this._bookings.unshift(booking);
      postAction("save_booking", booking);
      return booking;
    },

    getBookingById: function (id) {
      if (!id) return null;
      const cleanId = id.toString().trim().toUpperCase();
      const bookings = this.getBookings();
      return bookings.find(b => (b.id && b.id.toUpperCase() === cleanId) || (b.phone && b.phone.includes(cleanId)));
    },

    updateBookingStatus: function (id, status, driverName, notes) {
      const booking = this._bookings.find(b => b.id === id);
      if (booking) {
        if (status) booking.status = status;
        if (driverName) booking.assignedDriver = driverName;
        if (notes) booking.adminNotes = notes;
        booking.updatedAt = new Date().toISOString();
        postAction("update_booking", {
          id: id,
          status: status,
          assignedDriver: driverName,
          adminNotes: notes
        });
        return booking;
      }
      return null;
    },

    getDrivers: function () {
      return this._drivers.slice();
    },

    saveDriver: function (driver) {
      this._drivers.unshift(driver);
      postAction("save_driver", driver);
      return driver;
    },

    updateDriverStatus: function (id, status) {
      const driver = this._drivers.find(d => d.id === id);
      if (driver) {
        driver.status = status;
        driver.updatedAt = new Date().toISOString();
        postAction("update_driver", { id: id, status: status });
        return driver;
      }
      return null;
    },

    refresh: async function () {
      try {
        const response = await fetch(ApnaConfig.googleScriptUrl + "?action=list", {
          method: "GET",
          cache: "no-store"
        });
        if (!response.ok) throw new Error("Unable to load Apps Script data");
        const data = await response.json();
        this._bookings = Array.isArray(data.bookings) ? data.bookings : [];
        this._drivers = Array.isArray(data.drivers) ? data.drivers : [];
        this._ready = true;
      } catch (error) {
        console.error("Apps Script data load failed:", error);
        this._ready = false;
      }
      return this._ready;
    },

    saveContact: function (contact) {
      return postAction("save_contact", contact);
    }
  };

  function postAction(action, payload) {
    return fetch(ApnaConfig.googleScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: action, data: payload })
    }).then(async response => {
      if (!response.ok) throw new Error("Apps Script request failed");
      return response.json().catch(() => ({ ok: true }));
    }).catch(error => {
      console.error("Apps Script save failed:", error);
      throw error;
    });
  }

  /**
   * Dynamic Fare Calculator
   */
  function calculatePickupDropFare(distanceKm) {
    const distance = Math.max(0, parseFloat(distanceKm) || 0);
    const config = ApnaConfig.pickupDrop;
    const firstSlabKm = Math.min(distance, config.firstSlabKm);
    const secondSlabKm = Math.max(0, Math.min(distance, config.secondSlabKm) - config.firstSlabKm);
    const thirdSlabKm = Math.max(0, distance - config.secondSlabKm);
    const firstSlabCharge = firstSlabKm * config.firstSlabRate;
    const secondSlabCharge = secondSlabKm * config.secondSlabRate;
    const thirdSlabCharge = thirdSlabKm * config.aboveSecondSlabRate;
    const rawDistanceFare = firstSlabCharge + secondSlabCharge + thirdSlabCharge;

    return {
      distanceKm: distance,
      firstSlabKm,
      secondSlabKm,
      thirdSlabKm,
      firstSlabCharge,
      secondSlabCharge,
      thirdSlabCharge,
      rawDistanceFare,
      minimumApplied: rawDistanceFare < config.minimumBooking,
      distanceFare: Math.max(config.minimumBooking, rawDistanceFare),
      minimumBooking: config.minimumBooking
    };
  }

  function calculateFare(options) {
    const planKey = options.planId || "3hr_city";
    const plan = ApnaConfig.plans[planKey] || ApnaConfig.plans["3hr_city"];
    const transmissionKey = options.transmission || "manual";
    const transmission = ApnaConfig.transmissions[transmissionKey] || ApnaConfig.transmissions["manual"];
    const roadDistance = parseFloat(options.roadDistance) || 0;
    const dayOvertimeHours = Math.max(0, parseInt(options.dayOvertimeHours, 10) || 0);
    const legacyExtraHours = Math.max(0, parseInt(options.extraHours, 10) || 0);
    const nightOvertimeHours = Math.max(0, parseInt(options.nightOvertimeHours, 10) || 0);
    const isNightDuty = Boolean(options.isNightDuty);
    const resolvedNightHours = nightOvertimeHours || (isNightDuty ? legacyExtraHours : 0);
    const resolvedDayHours = dayOvertimeHours || (isNightDuty ? 0 : legacyExtraHours);

    const pickupDrop = planKey === "pickup_drop" ? calculatePickupDropFare(roadDistance) : null;
    const baseFare = pickupDrop ? 0 : plan.basePrice;
    const distanceFare = pickupDrop ? pickupDrop.distanceFare : 0;
    const transmissionAddon = transmission.surcharge;
    const dayOvertimeCost = resolvedDayHours * ApnaConfig.overtime.dayRate;
    const nightOvertimeCost = resolvedNightHours * ApnaConfig.overtime.nightRate;
    const extraHoursCost = dayOvertimeCost + nightOvertimeCost;

    const totalFare = baseFare + distanceFare + transmissionAddon + extraHoursCost;
    const advanceAmount = Math.min(ApnaConfig.defaultAdvanceAmount, totalFare);
    const balancePayable = totalFare - advanceAmount;

    return {
      plan,
      transmission,
      roadDistance,
      pickupDrop,
      dayOvertimeHours: resolvedDayHours,
      nightOvertimeHours: resolvedNightHours,
      extraHours: resolvedDayHours + resolvedNightHours,
      isNightDuty: resolvedNightHours > 0,
      baseFare,
      distanceFare,
      transmissionAddon,
      extraHoursCost,
      dayOvertimeCost,
      nightOvertimeCost,
      nightAllowance: nightOvertimeCost,
      additionalCharges: ApnaConfig.additionalCharges,
      cancellationFee: ApnaConfig.cancellationFee,
      protection: ApnaConfig.protection,
      totalFare,
      advanceAmount,
      balancePayable
    };
  }

  /**
   * Dynamic UPI URL Generator
   * Generates standard NPCI UPI Intent link for GPay, PhonePe, Paytm, etc.
   */
  function generateUPIUrl(amount, bookingId, note) {
    const upiId = ApnaConfig.upiId;
    const payeeName = encodeURIComponent(ApnaConfig.payeeName);
    const transNote = encodeURIComponent(note || `Advance Booking ${bookingId}`);
    return `upi://pay?pa=${upiId}&pn=${payeeName}&am=${amount}&cu=INR&tn=${transNote}`;
  }

  /**
   * Render dynamic QR Code into any container element
   */
  function renderQRCode(containerElement, text, size) {
    if (!containerElement) return;
    containerElement.innerHTML = "";
    const qrSize = size || 180;

    if (window.QRCode) {
      try {
        new window.QRCode(containerElement, {
          text: text,
          width: qrSize,
          height: qrSize,
          colorDark: "#124265",
          colorLight: "#ffffff",
          correctLevel: window.QRCode.CorrectLevel.M
        });
        return;
      } catch (err) {
        console.warn("QRCode canvas error, using fallback image:", err);
      }
    }

    // Fallback using quick SVG/API
    const img = document.createElement("img");
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${qrSize}x${qrSize}&data=${encodeURIComponent(text)}&color=12-42-65`;
    img.alt = "UPI Payment QR Code";
    img.className = "img-fluid rounded shadow-sm";
    img.style.maxWidth = `${qrSize}px`;
    containerElement.appendChild(img);
  }

  /**
   * Unique ID Generator
   */
  function generateBookingId() {
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const timestamp = Date.now().toString().slice(-3);
    return `AD-${randomDigits}-${timestamp}`;
  }

  function generateDriverId() {
    const randomDigits = Math.floor(100 + Math.random() * 900);
    return `DRV-${randomDigits}`;
  }

  /**
   * WhatsApp Message Generators
   */
  function createCustomerWhatsAppLink(booking) {
    const lines = [
      `🚗 *NEW DRIVER BOOKING REQUEST*`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `📋 *Booking ID:* ${booking.id}`,
      `👤 *Customer:* ${booking.name}`,
      `📞 *Phone:* ${booking.phone}`,
      `📍 *Pickup Area:* ${booking.location}`,
      `🗓️ *Date:* ${booking.date}`,
      `⏰ *Reporting Time:* ${booking.time}`,
      `📦 *Package:* ${booking.planName}`,
      `⚙️ *Transmission:* ${booking.transmissionName || "Manual"}`,
      `💰 *Total Fare:* ₹${booking.totalFare}`,
      `💳 *Advance Payable:* ₹${booking.advanceAmount}`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      booking.message ? `💬 *Notes:* ${booking.message}\n` : "",
      `Please confirm driver assignment promptly. Thank you!`
    ].filter(Boolean);

    const text = encodeURIComponent(lines.join("\n"));
    return `https://wa.me/${ApnaConfig.whatsappNumber}?text=${text}`;
  }

  function createDriverDispatchWhatsAppLink(booking, driverPhone, driverName) {
    const lines = [
      `🚨 *APNA DRIVER - TRIP ASSIGNMENT*`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `Hello ${driverName || "Driver Partner"}, you have a new trip:`,
      `📋 *Booking Ref:* #${booking.id}`,
      `👤 *Customer Name:* ${booking.name}`,
      `📞 *Customer Phone:* ${booking.phone}`,
      `📍 *Pickup Location:* ${booking.location}`,
      `🗓️ *Date:* ${booking.date}`,
      `⏰ *Time:* ${booking.time}`,
      `📦 *Duty Plan:* ${booking.planName}`,
      `⚙️ *Car Type:* ${booking.transmissionName || "Manual"}`,
      `💰 *Trip Amount:* ₹${booking.totalFare}`,
      `━━━━━━━━━━━━━━━━━━━━━`,
      `Please reply *ACCEPT* immediately to confirm duty.`
    ];

    const text = encodeURIComponent(lines.join("\n"));
    const phone = (driverPhone || "").replace(/[^0-9]/g, "");
    return `https://wa.me/${phone}?text=${text}`;
  }

  // Export to global namespace
  window.ApnaPlatform = {
    config: ApnaConfig,
    storage: Storage,
    calculateFare: calculateFare,
    generateUPIUrl: generateUPIUrl,
    renderQRCode: renderQRCode,
    generateBookingId: generateBookingId,
    generateDriverId: generateDriverId,
    createCustomerWhatsAppLink: createCustomerWhatsAppLink,
    createDriverDispatchWhatsAppLink: createDriverDispatchWhatsAppLink
  };

})(window);

