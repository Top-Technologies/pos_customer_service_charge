# -*- coding: utf-8 -*-
from odoo import api, fields, models


class PosOrder(models.Model):
    _inherit = 'pos.order'

    service_charge_amount = fields.Monetary(
        string='Service Charge',
        compute='_compute_service_charge_amount',
        store=True,
        currency_field='currency_id',
    )
    service_charge_account_id = fields.Many2one(
        'account.account',
        string='Service Charge Account',
        related='config_id.service_charge_account_id',
        store=True,
        readonly=True,
    )

    @api.depends('lines.price_subtotal_incl', 'lines.is_service_charge_line')
    def _compute_service_charge_amount(self):
        for order in self:
            charge_lines = order.lines.filtered('is_service_charge_line')
            order.service_charge_amount = sum(charge_lines.mapped('price_subtotal_incl'))