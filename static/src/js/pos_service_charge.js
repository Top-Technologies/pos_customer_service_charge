/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { PosStore } from "@point_of_sale/app/store/pos_store";
import { PosOrder } from "@point_of_sale/app/models/pos_order";
import { roundPrecision } from "@web/core/utils/numbers";

patch(PosStore.prototype, {
    getActiveEmployeeId() {
        const cashier = typeof this.get_cashier === "function" ? this.get_cashier() : null;
        if (cashier && cashier.id) {
            return cashier.id;
        }
        if (this.employee && this.employee.id) {
            return this.employee.id;
        }
        return false;
    },

    getServiceChargeProduct() {
        const serviceProduct = this.config?.service_charge_product_id;
        if (!serviceProduct) {
            return null;
        }
        if (typeof serviceProduct === "object" && serviceProduct.id) {
            return serviceProduct;
        }
        return this.models?.["product.product"]?.get(serviceProduct) || null;
    },

    async applyServiceCharge() {
        const config = this.config;
        const order = this.get_order();
        if (!config.enable_service_charge || !order) {
            return;
        }
        const serviceProduct = this.getServiceChargeProduct();
        if (!serviceProduct) {
            return;
        }

        // Remove any prior service charge line before computing from current order items
        const existingLines = order
            .get_orderlines()
            .filter(
                (line) =>
                    line.is_service_charge_line || line.product_id?.id === serviceProduct.id
            );
        for (const line of existingLines) {
            order.removeOrderline(line);
        }

        const percent = Number(config.service_charge_percent || 0);
        if (percent <= 0) {
            return;
        }

        // Match receipt: service charge is % of pre-tax subtotal, then taxed as part of TXBL1
        const baseAmount = order.get_total_without_tax();
        const decimals = this.currency?.decimal_places ?? 2;
        const chargeAmount = roundPrecision((baseAmount * percent) / 100.0, 10 ** -decimals);
        if (chargeAmount <= 0) {
            return;
        }

        const employeeId = this.getActiveEmployeeId();
        await this.addLineToCurrentOrder(
            {
                product_id: serviceProduct,
                price_unit: chargeAmount,
                qty: 1,
            },
            {
                is_service_charge_line: true,
                service_employee_id: employeeId,
            }
        );
    },

    async pay() {
        await this.applyServiceCharge();
        return super.pay(...arguments);
    },
});

patch(PosOrder.prototype, {
    export_for_printing(baseUrl, headerData) {
        const result = super.export_for_printing(baseUrl, headerData);
        const config = this.config_id || this.pos?.config;
        const serviceProduct = config?.service_charge_product_id;
        const serviceProductId =
            typeof serviceProduct === "object" ? serviceProduct?.id : serviceProduct;

        const isServiceLine = (line) =>
            Boolean(
                line.is_service_charge_line ||
                    (serviceProductId && line.product_id?.id === serviceProductId)
            );

        const allLines = this.get_orderlines();
        const serviceLines = allLines.filter(isServiceLine);
        const itemLines = allLines.filter((line) => !isServiceLine(line));

        const serviceChargeAmount = serviceLines.reduce(
            (sum, line) => sum + (line.get_price_without_tax?.() || 0),
            0
        );
        const taxableBase = this.get_total_without_tax();
        const subtotalBeforeCharge = taxableBase - serviceChargeAmount;

        // Hide the service charge line from the normal product list on the receipt
        // and display product line prices before tax (POS receipt only).
        const fmt = this.env?.utils?.formatCurrency || ((v) => String(v));
        const itemLineByName = new Map();
        for (const l of itemLines) {
            const name = l.get_full_product_name?.();
            if (name && !itemLineByName.has(name)) {
                itemLineByName.set(name, l);
            }
        }
        const serviceLineNames = new Set(serviceLines.map((l) => l.get_full_product_name?.()));
        const filteredOrderlines = (result.orderlines || [])
            .filter(
                (line) => !line.is_service_charge_line && !serviceLineNames.has(line.productName)
            )
            .map((line) => {
                const orig = itemLineByName.get(line.productName);
                if (!orig) {
                    return line;
                }
                const priceExcl = orig.get_price_without_tax?.();
                const unitPriceExcl = orig.get_unit_price?.();
                return {
                    ...line,
                    price: priceExcl !== undefined ? fmt(priceExcl) : line.price,
                    unitPrice: unitPriceExcl !== undefined ? fmt(unitPriceExcl) : line.unitPrice,
                };
            });

        return {
            ...result,
            orderlines: filteredOrderlines,
            has_service_charge: serviceChargeAmount > 0,
            service_charge_amount: serviceChargeAmount,
            subtotal_before_service_charge: subtotalBeforeCharge,
            taxable_base: taxableBase,
            item_count: itemLines.reduce((sum, line) => sum + (line.get_quantity?.() || 0), 0),
        };
    },
});
