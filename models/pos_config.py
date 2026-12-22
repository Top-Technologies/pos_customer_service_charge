# -*- coding: utf-8 -*-
from odoo import api, fields, models
from odoo.exceptions import ValidationError


class PosConfig(models.Model):
    _inherit = 'pos.config'

    enable_service_charge = fields.Boolean(
        string='Enable Service Charge',
        default=False,
    )
    service_charge_percent = fields.Float(
        string='Service Charge (%)',
        default=5.0,
    )
    def _default_service_charge_product_id(self):
        return self.env.ref(
            'pos_customer_service_charge.product_service_charge',
            raise_if_not_found=False,
        )

    service_charge_product_id = fields.Many2one(
        'product.product',
        string='Service Charge Product',
        default=_default_service_charge_product_id,
        domain="[('available_in_pos', '=', True), ('type', '=', 'service')]",
        help='Service product used on POS orders for the service charge.',
    )
    service_charge_account_id = fields.Many2one(
        'account.account',
        string='Service Charge Account',
        check_company=True,
        domain="[('deprecated', '=', False)]",
        help='Account (such as your Customer Service account) where service charges are recorded.',
    )

    @api.constrains('enable_service_charge', 'service_charge_percent')
    def _check_service_charge_percent(self):
        for config in self:
            if config.enable_service_charge and (
                config.service_charge_percent < 0 or config.service_charge_percent > 100
            ):
                raise ValidationError('Service Charge (%) must be between 0 and 100.')

    @api.model
    def _load_pos_data(self, data):
        response = super()._load_pos_data(data)
        loaded_rows = response.get('data', []) if isinstance(response, dict) else []
        configs = self.browse([rec['id'] for rec in loaded_rows if rec.get('id')])
        config_map = {cfg.id: cfg for cfg in configs}
        for rec in loaded_rows:
            cfg = config_map.get(rec.get('id'))
            if cfg:
                rec['enable_service_charge'] = cfg.enable_service_charge
                rec['service_charge_percent'] = cfg.service_charge_percent
                rec['service_charge_product_id'] = (
                    cfg.service_charge_product_id.id if cfg.service_charge_product_id else False
                )
                rec['service_charge_account_id'] = (
                    cfg.service_charge_account_id.id if cfg.service_charge_account_id else False
                )
        return response