import { prisma } from "@/lib/prisma";

export async function deleteStoreCompletely(storeId: string) {
  await prisma.$transaction(async (tx) => {
    const purchases = await tx.purchase.findMany({
      where: { storeId },
      select: { id: true },
    });
    const purchaseIds = purchases.map((p) => p.id);
    if (purchaseIds.length > 0) {
      await tx.purchaseItem.deleteMany({
        where: { purchaseId: { in: purchaseIds } },
      });
    }

    await tx.purchase.deleteMany({ where: { storeId } });
    await tx.returnExchange.deleteMany({ where: { storeId } });
    await tx.expense.deleteMany({ where: { storeId } });
    await tx.diningTable.deleteMany({ where: { storeId } });
    await tx.kitchenOrder.deleteMany({ where: { storeId } });
    await tx.recipeIngredient.deleteMany({ where: { storeId } });
    await tx.coupon.deleteMany({ where: { storeId } });
    await tx.shiftRegister.deleteMany({ where: { storeId } });
    await tx.storeReminder.deleteMany({ where: { storeId } });
    await tx.offlineSyncLog.deleteMany({ where: { storeId } });

    await tx.upiPaymentOrder.deleteMany({ where: { storeId } });
    await tx.scannerScanEvent.deleteMany({ where: { storeId } });
    await tx.scannerStation.deleteMany({ where: { storeId } });
    await tx.messageLog.deleteMany({ where: { storeId } });
    await tx.storeMessagingConfig.deleteMany({ where: { storeId } });

    await tx.ledgerEntry.deleteMany({ where: { storeId } });
    await tx.stockMovement.deleteMany({ where: { storeId } });

    const invoices = await tx.invoice.findMany({
      where: { storeId },
      select: { id: true },
    });
    const invoiceIds = invoices.map((i) => i.id);
    if (invoiceIds.length > 0) {
      await tx.invoiceItem.deleteMany({
        where: { invoiceId: { in: invoiceIds } },
      });
    }
    await tx.invoice.deleteMany({ where: { storeId } });
    await tx.customer.deleteMany({ where: { storeId } });
    await tx.product.deleteMany({ where: { storeId } });

    // Remove store-scoped non-Super-Admin accounts
    await tx.user.deleteMany({
      where: { storeId, role: { not: "SUPER_ADMIN" } },
    });

    await tx.store.delete({ where: { id: storeId } });
  });
}

export async function purgeAllDummyDataExceptSuperAdmin() {
  return prisma.$transaction(async (tx) => {
    await tx.purchaseItem.deleteMany({});
    await tx.purchase.deleteMany({});
    await tx.returnExchange.deleteMany({});
    await tx.expense.deleteMany({});
    await tx.diningTable.deleteMany({});
    await tx.kitchenOrder.deleteMany({});
    await tx.recipeIngredient.deleteMany({});
    await tx.coupon.deleteMany({});
    await tx.shiftRegister.deleteMany({});
    await tx.storeReminder.deleteMany({});
    await tx.offlineSyncLog.deleteMany({});

    await tx.upiPaymentOrder.deleteMany({});
    await tx.scannerScanEvent.deleteMany({});
    await tx.scannerStation.deleteMany({});
    await tx.messageLog.deleteMany({});
    await tx.storeMessagingConfig.deleteMany({});

    await tx.ledgerEntry.deleteMany({});
    await tx.stockMovement.deleteMany({});
    await tx.invoiceItem.deleteMany({});
    await tx.invoice.deleteMany({});
    await tx.customer.deleteMany({});
    await tx.product.deleteMany({});
    await tx.masterBarcode.deleteMany({});
    await tx.customerAccount.deleteMany({});

    const deletedUsers = await tx.user.deleteMany({
      where: { role: { not: "SUPER_ADMIN" } },
    });
    // Ensure remaining Super Admin has no stale storeId
    await tx.user.updateMany({
      where: { role: "SUPER_ADMIN" },
      data: { storeId: null },
    });

    const deletedStores = await tx.store.deleteMany({});

    return {
      deletedStores: deletedStores.count,
      deletedUsers: deletedUsers.count,
    };
  });
}
