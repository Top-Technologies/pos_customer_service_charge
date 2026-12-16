# -*- coding: utf-8 -*-
{
    'name': 'POS Customer Service Charge',
    'version': '18.0.1.0.0',
    'category': 'Point of Sale',
    'summary': 'Configure service charge % per POS, post to a configured account, and track employee',
    'depends': ['point_of_sale', 'pos_hr', 'account'],
    'data': [
        'views/pos_config_views.xml',
        'views/pos_order_views.xml',
    ],
    'assets': {
        'point_of_sale._assets_pos': [
            'pos_customer_service_charge/static/src/js/pos_service_charge.js',
        ],
    },
    'installable': True,
    'application': False,
    'license': 'LGPL-3',
}