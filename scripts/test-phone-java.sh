#!/bin/sh
# Run: sh scripts/test-phone-java.sh
# Checks the phone's own message filter against the same examples as scripts/test-phone.mts. Needs only a JDK.
set -e
cd "$(dirname "$0")/.."
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT/in/lifeos/app"
cat > "$OUT/in/lifeos/app/FilterTest.java" <<'JAVA'
package in.lifeos.app;
public class FilterTest {
  static int failed;
  static void eq(String name, Object a, Object b) { boolean ok = a.equals(b); if (!ok) failed++; System.out.println((ok ? "  ok  " : "FAIL  ") + name + (ok ? "" : "  got " + a)); }
  public static void main(String[] x) {
    eq("payment", BankFilter.isBankPayment("A/c XX5678 debited by Rs.90.00 on 10-10-26 and credited to a/c XX0099 (RefNo 100000000001). - KCCBL"), true);
    eq("OTP with debit wording", BankFilter.isBankPayment("Your OTP is 123456, Rs.500 will be debited -SBI"), false);
    eq("one-time password", BankFilter.isBankPayment("One Time Password 4455 for Rs 20 debited KCCBL"), false);
    eq("friend", BankFilter.isBankPayment("bro I credited 500 to you"), false);
    eq("other bank", BankFilter.isBankPayment("HDFC: Rs 500 debited"), false);
    eq("bank, no payment", BankFilter.isBankPayment("SBI wishes you a happy Diwali"), false);
    eq("id vector (same in TypeScript)", BankFilter.signalId("AD-TEST", 1791000000000L, "\u0928\u092e\u0938\u094d\u0924\u0947 Rs.1 debited KCCBL"), "e7d835785a366119dfdf028da3c102c6a03a5ade2502878c9ef0ee1a628d5bdb");
    System.out.println(failed == 0 ? "\nall passed" : "\n" + failed + " failed");
    System.exit(failed == 0 ? 0 : 1);
  }
}
JAVA
javac -d "$OUT/c" android/app/src/main/java/in/lifeos/app/BankFilter.java "$OUT/in/lifeos/app/FilterTest.java"
java -cp "$OUT/c" in.lifeos.app.FilterTest
