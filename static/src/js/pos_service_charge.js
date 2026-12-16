/** @odoo-module **/

import { patch } from "@web/core/utils/patch";
import { PosStore } from "@point_of_sale/app/store/pos_store";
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

    async applyServiceCharge() {
        const config = this.config;
        const order = this.get_order();
        if (!config.enable_service_charge || !order) {
            return;
        }
        const serviceProduct = config.service_charge_product_id;
        if (!serviceProduct) {
            return;
        }

        // Remove any prior service charge line before computing from current order items
        const existingLines = order
            .get_orderlines()
            .filter((line) => line.product_id?.id === serviceProduct.id);
        for (const line of existingLines) {
            order.removeOrderline(line);
        }

        const percent = Number(config.service_charge_percent || 0);
        if (percent <= 0) {
            return;
        }

        const baseAmount = order.get_total_with_tax();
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