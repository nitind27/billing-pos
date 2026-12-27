import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.$transaction(async (tx) => {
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

  console.log("Dummy data wiped; only Super Admin kept:", result);
}

main()
  .catch((err) => {
    console.error("Cleanup error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
