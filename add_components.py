import yaml

with open('docs/openapi/openapi.yaml', 'r') as f:
    data = yaml.safe_load(f)

data['components'] = {
    'securitySchemes': {
        'bearerAuth': {
            'type': 'http',
            'scheme': 'bearer',
            'bearerFormat': 'JWT'
        },
        'cookieAuth': {
            'type': 'apiKey',
            'in': 'cookie',
            'name': 'auth_token'
        }
    },
    'parameters': {
        'Id': {
            'name': 'id',
            'in': 'path',
            'required': True,
            'schema': { 'type': 'string' }
        },
        'UserId': {
            'name': 'userId',
            'in': 'path',
            'required': True,
            'schema': { 'type': 'string' }
        },
        'Token': {
            'name': 'token',
            'in': 'path',
            'required': True,
            'schema': { 'type': 'string' }
        },
        'DocType': {
            'name': 'docType',
            'in': 'path',
            'required': True,
            'schema': { 'type': 'string' }
        },
        'DocId': {
            'name': 'docId',
            'in': 'path',
            'required': True,
            'schema': { 'type': 'string' }
        },
        'SkuMasterType': {
            'name': 'type',
            'in': 'path',
            'required': True,
            'schema': {
                'type': 'string',
                'enum': ['category', 'gender', 'color', 'size']
            }
        },
        'Search': {
            'name': 'search',
            'in': 'query',
            'schema': { 'type': 'string' }
        },
        'StatusFilter': {
            'name': 'status',
            'in': 'query',
            'schema': { 'type': 'string' }
        },
        'ProductIdQuery': {
            'name': 'productId',
            'in': 'query',
            'schema': { 'type': 'string' }
        }
    },
    'responses': {
        'BadRequest': {
            'description': 'Bad request',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'Unauthorized': {
            'description': 'Unauthorized',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'Forbidden': {
            'description': 'Forbidden',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'NotFound': {
            'description': 'Not found',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'Conflict': {
            'description': 'Conflict',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'PayloadTooLarge': {
            'description': 'Payload too large',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'UnsupportedMediaType': {
            'description': 'Unsupported media type',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'UnprocessableEntity': {
            'description': 'Unprocessable entity',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'TooManyRequests': {
            'description': 'Too many requests',
            'content': {
                'application/json': {
                    'schema': { '$ref': '#/components/schemas/Error' }
                }
            }
        },
        'ReportOk': {
            'description': 'Report data (snake_case keys)',
            'content': {
                'application/json': {
                    'schema': { 'type': 'object', 'additionalProperties': True }
                }
            }
        }
    },
    'schemas': {
        'Error': {
            'type': 'object',
            'properties': {
                'error': { 'type': 'string' },
                'message': { 'type': 'string' }
            }
        },
        'Role': {
            'type': 'string',
            'enum': ['client', 'sales_rep', 'operations', 'checker', 'treasury', 'reporting_manager', 'factor_admin', 'super_admin']
        },
        'SignupRequest': {
            'type': 'object',
            'required': ['email', 'password', 'companyName'],
            'properties': {
                'email': { 'type': 'string', 'format': 'email' },
                'password': { 'type': 'string', 'minLength': 6 },
                'companyName': { 'type': 'string', 'maxLength': 200 },
                'contactName': { 'type': 'string' },
                'phone': { 'type': 'string' }
            }
        },
        'LoginRequest': {
            'type': 'object',
            'required': ['email', 'password'],
            'properties': {
                'email': { 'type': 'string', 'format': 'email' },
                'password': { 'type': 'string' }
            }
        },
        'User': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'email': { 'type': 'string' },
                'companyName': { 'type': 'string' },
                'contactName': { 'type': 'string' },
                'phone': { 'type': 'string' },
                'photoUrl': { 'type': 'string' },
                'address': { 'type': 'string' },
                'roles': {
                    'type': 'array',
                    'items': { '$ref': '#/components/schemas/Role' }
                },
                'reportingManagerId': { 'type': ['string', 'null'] },
                'lastSeenAt': { 'type': ['string', 'null'] },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'UserSummary': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'email': { 'type': 'string' },
                'contactName': { 'type': 'string' },
                'roles': {
                    'type': 'array',
                    'items': { '$ref': '#/components/schemas/Role' }
                }
            }
        },
        'SkuMaster': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'masterType': { 'type': 'string', 'enum': ['category', 'gender', 'color', 'size'] },
                'code': { 'type': 'string' },
                'name': { 'type': 'string' },
                'active': { 'type': 'boolean' }
            }
        },
        'SkuMasterInput': {
            'type': 'object',
            'required': ['code', 'name'],
            'properties': {
                'code': { 'type': 'string' },
                'name': { 'type': 'string' },
                'active': { 'type': 'boolean' }
            }
        },
        'Product': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'clientId': { 'type': 'string' },
                'parentId': { 'type': ['string', 'null'] },
                'skuLevel': { 'type': ['string', 'null'], 'enum': ['parent', 'color', 'variant', None] },
                'sku': { 'type': 'string' },
                'name': { 'type': 'string' },
                'description': { 'type': 'string' },
                'category': { 'type': 'string' },
                'subcategory': { 'type': 'string' },
                'gender': { 'type': 'string' },
                'brand': { 'type': 'string' },
                'model': { 'type': 'string' },
                'size': { 'type': 'string' },
                'color': { 'type': 'string' },
                'unitOfMeasure': { 'type': 'string' },
                'hsnCode': { 'type': 'string' },
                'gstRate': { 'type': 'number' },
                'skuUnitPrice': { 'type': 'number' },
                'mrp': { 'type': 'number' },
                'unitPrice': { 'type': 'number' },
                'unitCost': { 'type': 'number' },
                'reorderLevel': { 'type': 'number' },
                'status': { 'type': 'string' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'ProductInput': {
            'type': 'object',
            'required': ['sku', 'name', 'unitPrice', 'unitCost'],
            'properties': {
                'sku': { 'type': 'string' },
                'name': { 'type': 'string' },
                'description': { 'type': 'string' },
                'category': { 'type': 'string' },
                'subcategory': { 'type': 'string' },
                'gender': { 'type': 'string' },
                'brand': { 'type': 'string' },
                'size': { 'type': 'string' },
                'color': { 'type': 'string' },
                'unitOfMeasure': { 'type': 'string' },
                'hsnCode': { 'type': 'string' },
                'gstRate': { 'type': 'number' },
                'unitPrice': { 'type': 'number' },
                'unitCost': { 'type': 'number' },
                'mrp': { 'type': 'number' },
                'reorderLevel': { 'type': 'number' },
                'leadTimeDays': { 'type': 'number' },
                'safetyStockDays': { 'type': 'number' },
                'supplierId': { 'type': 'string' },
                'minimumOrderQuantity': { 'type': 'number' },
                'orderMultiple': { 'type': 'number' },
                'imageUrl': { 'type': 'string' },
                'status': { 'type': 'string' }
            }
        },
        'Debtor': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'name': { 'type': 'string' },
                'debtorCode': { 'type': 'string' },
                'industry': { 'type': 'string' },
                'city': { 'type': 'string' },
                'state': { 'type': 'string' },
                'country': { 'type': 'string' },
                'postalCode': { 'type': 'string' },
                'phone': { 'type': 'string' },
                'website': { 'type': 'string' },
                'contactName': { 'type': 'string' },
                'contactEmail': { 'type': 'string' },
                'contactDesignation': { 'type': 'string' },
                'contactPhone': { 'type': 'string' },
                'customerType': { 'type': 'string' },
                'paymentTermsDays': { 'type': 'number' },
                'paymentTermsType': { 'type': 'string' },
                'creditLimit': { 'type': 'number' },
                'enforceCreditLimit': { 'type': 'boolean' },
                'gstin': { 'type': 'string' },
                'panCardNo': { 'type': 'string' },
                'notes': { 'type': 'string' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'DebtorInput': {
            'type': 'object',
            'required': ['name'],
            'properties': {
                'name': { 'type': 'string' },
                'industry': { 'type': 'string' },
                'city': { 'type': 'string' },
                'state': { 'type': 'string' },
                'country': { 'type': 'string' },
                'postalCode': { 'type': 'string' },
                'phone': { 'type': 'string' },
                'contactName': { 'type': 'string' },
                'contactEmail': { 'type': 'string' },
                'contactPhone': { 'type': 'string' },
                'customerType': { 'type': 'string', 'enum': ['Dealer', 'Distributor', 'Retailer', 'Defence', 'Others'] },
                'paymentTermsDays': { 'type': 'number' },
                'paymentTermsType': { 'type': 'string', 'enum': ['credit', 'advance_full', 'advance_partial', 'on_delivery'] },
                'creditLimit': { 'type': 'number' },
                'gstin': { 'type': 'string' },
                'panCardNo': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'Supplier': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'companyName': { 'type': 'string' },
                'contactName': { 'type': 'string' },
                'contactEmail': { 'type': 'string' },
                'contactPhone': { 'type': 'string' },
                'gstin': { 'type': 'string' },
                'panCardNo': { 'type': 'string' },
                'city': { 'type': 'string' },
                'state': { 'type': 'string' },
                'country': { 'type': 'string' },
                'paymentTermsDays': { 'type': 'number' },
                'creditLimit': { 'type': 'number' },
                'status': { 'type': 'string' },
                'notes': { 'type': 'string' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'SupplierInput': {
            'type': 'object',
            'required': ['companyName'],
            'properties': {
                'companyName': { 'type': 'string' },
                'contactName': { 'type': 'string' },
                'contactEmail': { 'type': 'string' },
                'contactPhone': { 'type': 'string' },
                'gstin': { 'type': 'string' },
                'panCardNo': { 'type': 'string' },
                'city': { 'type': 'string' },
                'state': { 'type': 'string' },
                'country': { 'type': 'string' },
                'paymentTermsDays': { 'type': 'number' },
                'creditLimit': { 'type': 'number' },
                'status': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'StockLocation': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'name': { 'type': 'string' },
                'locationType': { 'type': 'string' },
                'status': { 'type': 'string' }
            }
        },
        'StockLocationInput': {
            'type': 'object',
            'required': ['name'],
            'properties': {
                'name': { 'type': 'string' },
                'locationType': { 'type': 'string' },
                'status': { 'type': 'string' }
            }
        },
        'StockMovement': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'productId': { 'type': 'string' },
                'itemName': { 'type': 'string' },
                'sku': { 'type': 'string' },
                'unit': { 'type': 'string' },
                'direction': { 'type': 'string', 'enum': ['in', 'out'] },
                'quantity': { 'type': 'number' },
                'unitCost': { 'type': 'number' },
                'reason': { 'type': 'string' },
                'notes': { 'type': 'string' },
                'status': { 'type': 'string', 'enum': ['draft', 'confirmed'] },
                'warehouse': { 'type': 'string' },
                'sourceLocationId': { 'type': 'string' },
                'destinationLocationId': { 'type': 'string' },
                'movementDate': { 'type': 'string' },
                'createdByName': { 'type': 'string' },
                'createdAt': { 'type': 'string' }
            }
        },
        'StockMovementInput': {
            'type': 'object',
            'required': ['direction', 'quantity'],
            'properties': {
                'productId': { 'type': 'string' },
                'itemName': { 'type': 'string' },
                'sku': { 'type': 'string' },
                'unit': { 'type': 'string' },
                'direction': { 'type': 'string', 'enum': ['in', 'out'] },
                'quantity': { 'type': 'number' },
                'unitCost': { 'type': 'number' },
                'reason': { 'type': 'string' },
                'notes': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'sourceLocationId': { 'type': 'string' },
                'destinationLocationId': { 'type': 'string' },
                'movementDate': { 'type': 'string' }
            }
        },
        'Invoice': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'invoiceNumber': { 'type': 'string' },
                'debtorId': { 'type': 'string' },
                'goodsSalesOrderId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'subtotal': { 'type': 'number' },
                'taxAmount': { 'type': 'number' },
                'grandTotal': { 'type': 'number' },
                'amount': { 'type': 'number' },
                'amountReceived': { 'type': 'number' },
                'status': { 'type': 'string' },
                'issueDate': { 'type': 'string' },
                'dueDate': { 'type': 'string' },
                'irn': { 'type': 'string' },
                'ewbNumber': { 'type': 'string' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'InvoiceInput': {
            'type': 'object',
            'required': ['debtorId', 'goodsSalesOrderId', 'lines'],
            'properties': {
                'debtorId': { 'type': 'string' },
                'goodsSalesOrderId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'freight': { 'type': 'number' },
                'issueDate': { 'type': 'string' },
                'dueDate': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'PurchaseInvoice': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'vendorId': { 'type': 'string' },
                'supplierName': { 'type': 'string' },
                'invoiceNumber': { 'type': 'string' },
                'goodsPurchaseOrderId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'amount': { 'type': 'number' },
                'amountPaid': { 'type': 'number' },
                'balanceDue': { 'type': 'number' },
                'status': { 'type': 'string' },
                'issueDate': { 'type': 'string' },
                'dueDate': { 'type': 'string' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'PurchaseInvoiceInput': {
            'type': 'object',
            'required': ['vendorId', 'invoiceNumber', 'goodsPurchaseOrderId', 'lines'],
            'properties': {
                'vendorId': { 'type': 'string' },
                'invoiceNumber': { 'type': 'string' },
                'goodsPurchaseOrderId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'issueDate': { 'type': 'string' },
                'dueDate': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'PurchaseOrder': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'side': { 'type': 'string', 'enum': ['sales', 'purchase'] },
                'poNumber': { 'type': 'string' },
                'proformaNumber': { 'type': 'string' },
                'status': { 'type': 'string' },
                'proformaStatus': { 'type': 'string' },
                'debtorId': { 'type': 'string' },
                'vendorId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'advancePct': { 'type': 'number' },
                'amount': { 'type': 'number' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'PurchaseOrderInput': {
            'type': 'object',
            'required': ['side', 'lines'],
            'properties': {
                'side': { 'type': 'string', 'enum': ['sales', 'purchase'] },
                'debtorId': { 'type': 'string' },
                'vendorId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'advancePct': { 'type': 'number' },
                'paymentTerms': { 'type': 'string' },
                'expectedDate': { 'type': 'string' }
            }
        },
        'GoodsPurchaseOrder': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'poNumber': { 'type': 'string' },
                'supplierId': { 'type': 'string' },
                'supplierName': { 'type': 'string' },
                'buyerName': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'status': { 'type': 'string' },
                'supplierApprovalStatus': { 'type': 'string' },
                'grandTotal': { 'type': 'number' },
                'expectedDeliveryDate': { 'type': 'string' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'GoodsPurchaseOrderInput': {
            'type': 'object',
            'required': ['lines'],
            'properties': {
                'supplierId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'expectedDeliveryDate': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'GoodsReceipt': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'receiptNumber': { 'type': 'string' },
                'goodsPurchaseOrderId': { 'type': 'string' },
                'poNumber': { 'type': 'string' },
                'supplierId': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'receivedDate': { 'type': 'string' },
                'status': { 'type': 'string' },
                'stockCredited': { 'type': 'boolean' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'createdAt': { 'type': 'string' }
            }
        },
        'GoodsReceiptInput': {
            'type': 'object',
            'required': ['goodsPurchaseOrderId', 'lines'],
            'properties': {
                'goodsPurchaseOrderId': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'receivedDate': { 'type': 'string' },
                'challanNumber': { 'type': 'string' },
                'receivingLocationId': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'notes': { 'type': 'string' }
            }
        },
        'GoodsSalesOrder': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'soNumber': { 'type': 'string' },
                'customerId': { 'type': 'string' },
                'customerName': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'status': { 'type': 'string' },
                'warehouseStatus': { 'type': 'string' },
                'stockStatus': { 'type': 'string' },
                'paymentTermsType': { 'type': 'string' },
                'advancePct': { 'type': 'number' },
                'grandTotal': { 'type': 'number' },
                'createdAt': { 'type': 'string' },
                'updatedAt': { 'type': 'string' }
            }
        },
        'GoodsSalesOrderInput': {
            'type': 'object',
            'required': ['customerId', 'lines'],
            'properties': {
                'customerId': { 'type': 'string' },
                'contactPerson': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'paymentTermId': { 'type': 'string' },
                'freight': { 'type': 'number' }
            }
        },
        'GoodsDispatch': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'dispatchNumber': { 'type': 'string' },
                'goodsSalesOrderId': { 'type': 'string' },
                'soNumber': { 'type': 'string' },
                'customerId': { 'type': 'string' },
                'customerName': { 'type': 'string' },
                'deliveryAddress': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'dispatchDate': { 'type': 'string' },
                'status': { 'type': 'string' },
                'shippingStatus': { 'type': 'string' },
                'stockDebited': { 'type': 'boolean' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'createdAt': { 'type': 'string' }
            }
        },
        'GoodsDispatchInput': {
            'type': 'object',
            'required': ['goodsSalesOrderId', 'lines'],
            'properties': {
                'goodsSalesOrderId': { 'type': 'string' },
                'deliveryAddress': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'dispatchDate': { 'type': 'string' },
                'transporterName': { 'type': 'string' },
                'trackingNumber': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'notes': { 'type': 'string' }
            }
        },
        'PaymentReceipt': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'salesOrderId': { 'type': 'string' },
                'invoiceId': { 'type': 'string' },
                'amount': { 'type': 'number' },
                'utr': { 'type': 'string' },
                'paymentMode': { 'type': 'string' },
                'proofUrl': { 'type': 'string' },
                'status': { 'type': 'string', 'enum': ['submitted', 'verified', 'rejected'] },
                'receiptDate': { 'type': 'string' }
            }
        },
        'PaymentReceiptInput': {
            'type': 'object',
            'required': ['amount'],
            'properties': {
                'salesOrderId': { 'type': 'string' },
                'proformaId': { 'type': 'string' },
                'invoiceId': { 'type': 'string' },
                'amount': { 'type': 'number' },
                'utr': { 'type': 'string' },
                'paymentMode': { 'type': 'string' },
                'receiptDate': { 'type': 'string' },
                'collectionAccount': { 'type': 'string' }
            }
        },
        'Advance': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'side': { 'type': 'string', 'enum': ['sales', 'purchase'] },
                'amount': { 'type': 'number' },
                'purchaseOrderId': { 'type': 'string' },
                'invoiceId': { 'type': 'string' },
                'purchaseInvoiceId': { 'type': 'string' },
                'status': { 'type': 'string' },
                'advanceDate': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'AdvanceInput': {
            'type': 'object',
            'required': ['side', 'amount'],
            'properties': {
                'side': { 'type': 'string', 'enum': ['sales', 'purchase'] },
                'amount': { 'type': 'number' },
                'purchaseOrderId': { 'type': 'string' },
                'invoiceId': { 'type': 'string' },
                'purchaseInvoiceId': { 'type': 'string' },
                'advanceDate': { 'type': 'string' },
                'paymentRef': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'CreditDebitNote': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'kind': { 'type': 'string', 'enum': ['credit', 'debit'] },
                'noteNumber': { 'type': 'string' },
                'noteDate': { 'type': 'string' },
                'amount': { 'type': 'number' },
                'reason': { 'type': 'string' },
                'status': { 'type': 'string' },
                'counterparty': { 'type': 'string' },
                'createdAt': { 'type': 'string' }
            }
        },
        'CreditDebitNoteInput': {
            'type': 'object',
            'required': ['kind', 'amount'],
            'properties': {
                'kind': { 'type': 'string', 'enum': ['credit', 'debit'] },
                'amount': { 'type': 'number' },
                'reason': { 'type': 'string' },
                'purchaseInvoiceId': { 'type': 'string' },
                'invoiceId': { 'type': 'string' },
                'supplierId': { 'type': 'string' },
                'noteDate': { 'type': 'string' }
            }
        },
        'PurchaseReturn': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'returnNumber': { 'type': 'string' },
                'purchaseInvoiceId': { 'type': 'string' },
                'supplierId': { 'type': 'string' },
                'supplierName': { 'type': 'string' },
                'returnDate': { 'type': 'string' },
                'reason': { 'type': 'string' },
                'status': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'subtotal': { 'type': 'number' },
                'gstTotal': { 'type': 'number' },
                'totalAmount': { 'type': 'number' },
                'createdAt': { 'type': 'string' }
            }
        },
        'PurchaseReturnInput': {
            'type': 'object',
            'required': ['purchaseInvoiceId', 'reason', 'lines'],
            'properties': {
                'purchaseInvoiceId': { 'type': 'string' },
                'reason': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } },
                'returnDate': { 'type': 'string' },
                'warehouse': { 'type': 'string' },
                'notes': { 'type': 'string' }
            }
        },
        'Expense': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'category': { 'type': 'string' },
                'amount': { 'type': 'number' },
                'expenseDate': { 'type': 'string' },
                'description': { 'type': 'string' },
                'status': { 'type': 'string' }
            }
        },
        'ExpenseInput': {
            'type': 'object',
            'required': ['amount'],
            'properties': {
                'category': { 'type': 'string' },
                'amount': { 'type': 'number' },
                'expenseDate': { 'type': 'string' },
                'description': { 'type': 'string' }
            }
        },
        'ChartOfAccount': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'name': { 'type': 'string' },
                'type': { 'type': 'string', 'enum': ['asset', 'liability', 'equity', 'expense', 'other_expense', 'other_income'] },
                'subtype': { 'type': 'string' },
                'isSystem': { 'type': 'boolean' }
            }
        },
        'ChartOfAccountInput': {
            'type': 'object',
            'required': ['name', 'type'],
            'properties': {
                'name': { 'type': 'string' },
                'type': { 'type': 'string', 'enum': ['asset', 'liability', 'equity', 'expense', 'other_expense', 'other_income'] },
                'subtype': { 'type': 'string' }
            }
        },
        'Journal': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'journalDate': { 'type': 'string' },
                'status': { 'type': 'string' },
                'source': { 'type': 'string' },
                'notes': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } }
            }
        },
        'JournalInput': {
            'type': 'object',
            'required': ['journalDate', 'lines'],
            'properties': {
                'journalDate': { 'type': 'string' },
                'source': { 'type': 'string' },
                'notes': { 'type': 'string' },
                'lines': { 'type': 'array', 'items': { 'type': 'object', 'additionalProperties': True } }
            }
        },
        'CashAccount': {
            'type': 'object',
            'properties': {
                'id': { 'type': 'string' },
                'accountName': { 'type': 'string' },
                'accountType': { 'type': 'string' },
                'currentBalance': { 'type': 'number' },
                'restrictedBalance': { 'type': 'number' },
                'status': { 'type': 'string' }
            }
        }
    }
}

with open('docs/openapi/openapi.yaml', 'w') as f:
    yaml.dump(data, f, default_flow_style=False, sort_keys=False)

print('Full components section added successfully')