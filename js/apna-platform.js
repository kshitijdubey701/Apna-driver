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
        name: "Short City Tour",
        hours: 3,
        basePrice: 399,
        overtimeRate: 99,
        badge: "Most Popular",
        desc: "Ideal for city shopping, doctor visits, meetings & local errands."
      },
      "10hr_full": {
        id: "10hr_full",
        name: "Full-Day City Tour",
        hours: 10,
        basePrice: 899,
        overtimeRate: 99,
        badge: "Best Value",
        desc: "10 hours of dedicated city service for family or business."
      },
      "12hr_city": {
        id: "12hr_city",
        name: "Extended City Tour",
        hours: 12,
        basePrice: 999,
        overtimeRate: 99,
        badge: "City Pro",
        desc: "Full 12-hour city duty for extended itineraries."
      },
      "12hr_outstation": {
        id: "12hr_outstation",
        name: "12-Hr Outstation Tour",
        hours: 12,
        basePrice: 1499,
        overtimeRate: 99,
        badge: "Outstation",
        desc: "Trips to nearby destinations: Bhopal, Nagpur, Kanha, Bandhavgarh."
      },
      "24hr_long": {
        id: "24hr_long",
        name: "24-Hour Round-the-Clock",
        hours: 24,
        basePrice: 1799,
        overtimeRate: 99,
        badge: "Long Tour",
        desc: "All-day, overnight, weddings & multi-day journeys."
      },
      "pickup_drop": {
        id: "pickup_drop",
        name: "Airport / Station Express",
        hours: 2,
        basePrice: 499,
        overtimeRate: 99,
        badge: "Transfer",
        desc: "Reliable airport, railway station or hospital transfers."
      }
    },
    transmissions: {
      manual: { id: "manual", name: "Manual Transmission", surcharge: 0 },
      automatic: { id: "automatic", name: "Automatic Transmission", surcharge: 50 },
      luxury: { id: "luxury", name: "Luxury / SUV / 4x4", surcharge: 150 }
    },
    nightSurcharge: 150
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
  function calculateFare(options) {
    const planKey = options.planId || "3hr_city";
    const plan = ApnaConfig.plans[planKey] || ApnaConfig.plans["3hr_city"];
    const transmissionKey = options.transmission || "manual";
    const transmission = ApnaConfig.transmissions[transmissionKey] || ApnaConfig.transmissions["manual"];
    const extraHours = parseInt(options.extraHours, 10) || 0;
    const isNightDuty = Boolean(options.isNightDuty);

    const baseFare = plan.basePrice;
    const transmissionAddon = transmission.surcharge;
    const extraHoursCost = extraHours * plan.overtimeRate;
    const nightAllowance = isNightDuty ? ApnaConfig.nightSurcharge : 0;

    const totalFare = baseFare + transmissionAddon + extraHoursCost + nightAllowance;
    const advanceAmount = Math.min(ApnaConfig.defaultAdvanceAmount, totalFare);
    const balancePayable = totalFare - advanceAmount;

    return {
      plan,
      transmission,
      extraHours,
      isNightDuty,
      baseFare,
      transmissionAddon,
      extraHoursCost,
      nightAllowance,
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


