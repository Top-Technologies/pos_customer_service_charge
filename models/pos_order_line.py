# -*- coding: utf-8 -*-
from odoo import api, fields, models


class PosOrderLine(models.Model):
    _inherit = 'pos.order.line'

    is_service_charge_line = fields.Boolean(
        string='Is Service Charge',
        default=False,
    )
    service_employee_id = fields.Many2one(
        'hr.employee',
        string='Service Employee',
        help='Employee active when the service charge was applied.',
    )

    @api.model
    def _load_pos_data_fields(self, config_id):
        fields_list = super()._load_pos_data_fields(config_id)
        for fname in ['is_service_charge_line', 'service_employee_id']:
            if fname not in fields_list:
                fields_list.append(fname)
        return fields_list

    def _prepare_invoice_line(self, line_values):
        res = super()._prepare_invoice_line(line_values)
        account = self.order_id.config_id.service_charge_account_id
        if self.is_service_charge_line and account:
            res['account_id'] = account.id
        return res