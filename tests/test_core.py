"""Tests for the masking core. No optional deps required."""



from document_masker.core import Masker, luhn, out_path


def test_luhn():
    assert luhn("4111111111111111")          # valid Visa test number
    assert luhn("4012888888881881")          # valid
    assert not luhn("4111111111111112")      # bad checksum
    assert not luhn("1234567812345678")      # random


def test_email():
    out = Masker().mask("reach me at john.smith@company.com please")
    assert "john.smith@company.com" not in out
    assert out.endswith(".com please")       # TLD preserved


def test_card_luhn_valid_masked():
    out = Masker(mask_char="X").mask("Card 4111 1111 1111 1111 end")
    assert out == "Card XXXX XXXX XXXX 1111 end"


def test_card_invalid_untouched():
    text = "Order 9999 and code 1234 5678 9012 3456 stay"
    # second number fails Luhn, so nothing is masked
    assert Masker().mask(text) == text


def test_ssn():
    assert Masker(mask_char="X").mask("SSN 123-45-6789") == "SSN XXX-XX-6789"


def test_phone():
    out = Masker(mask_char="X").mask("call 415-555-0198 now")
    assert out == "call XXX-XXX-0198 now"


def test_keep_last4_off():
    out = Masker(mask_char="X", keep_last4=False).mask("SSN 123-45-6789")
    assert out == "SSN XXX-XX-XXXX"


def test_mask_char_options():
    for ch in ["X", "x", "*", "#"]:
        out = Masker(mask_char=ch).mask("SSN 123-45-6789")
        assert out == "SSN %s%s%s-%s%s-6789" % (ch, ch, ch, ch, ch)


def test_extra_terms_case_insensitive():
    out = Masker(mask_char="X", extra_terms=["Acme Corp"]).mask("From ACME CORP today")
    assert "ACME CORP" not in out
    assert "XXXXXXXXX" in out


def test_toggle_off_disables():
    assert Masker(email=False).mask("a@b.com") == "a@b.com"


def test_changed_flag():
    m = Masker()
    assert m.changed("SSN 123-45-6789")
    assert not m.changed("nothing sensitive here")
    assert not m.changed("")


def test_out_path():
    assert out_path("/tmp/invoice.pdf") == "/tmp/invoice_masked.pdf"
    assert out_path("report.docx") == "report_masked.docx"


# --- expanded detectors ---------------------------------------------------

def test_ipv4():
    assert Masker(mask_char="X").mask("host 10.25.64.112 up") == "host XX.XX.XX.XXX up"


def test_mac():
    out = Masker(mask_char="X").mask("mac 00:1A:2B:3C:4D:5E")
    assert "00:1A" not in out and out.count(":") == 5


def test_jwt():
    jwt = "eyJhbGciOiJIUzI1NiJ9.PAYLOAD123.SIG456"
    assert jwt not in Masker().mask("token " + jwt)


def test_api_key():
    key = "sk_test_51NxQpYJQWERTY123456789ABCDEFG"
    assert key not in Masker().mask("key=" + key)


def test_tin():
    out = Masker(mask_char="X").mask("value 92-7845123 end")
    assert "92-7845123" not in out


def test_routing_aba_valid_only():
    # 072000805 is a valid ABA number -> masked even with the phone detector off.
    assert "072000805" not in Masker(phone=False).mask("rtn 072000805")
    # An invalid ABA number is left alone by the routing detector.
    assert Masker(phone=False).mask("num 111111111 x") == "num 111111111 x"


def test_labels_mask_value():
    m = Masker(mask_char="X", sensitive_labels=["Customer ID", "Passport Number"])
    out = m.mask("Customer ID: CUST-784512\nPassport Number: X54892136")
    assert "CUST-784512" not in out
    assert "X54892136" not in out
    assert out.startswith("Customer ID: X")


def test_custom_regex():
    m = Masker(mask_char="X", custom_patterns=[r"TICKET-\d+"])
    assert "TICKET-99" not in m.mask("ref TICKET-99 open")


def test_dte_sample_no_leaks():
    from document_masker.presets import PRESETS
    doc = (
        "Customer Name: Michael Anderson\n"
        "Customer ID: CUST-784512\n"
        "SSN: 123-45-6154\n"
        "Primary Email: michael.anderson@company.com\n"
        "Mobile: +1 (313) 555-8124\n"
        "Credit Card: 4111 1111 1111 1111\n"
        "Passport Number: X54892136\n"
        "TIN: 92-7845123\n"
        "MAC Address: 00:1A:2B:3C:4D:5E\n"
        "IPv4: 10.25.64.112\n"
        "API Key: sk_test_51NxQpYJQWERTY123456789ABCDEFG\n"
        "JWT: eyJhbGciOiJIUzI1NiJ9.TESTPAYLOAD.TESTSIG\n"
    )
    out = Masker(sensitive_labels=PRESETS["dte"]).mask(doc)
    for secret in [
        "Michael Anderson", "CUST-784512", "123-45-6154",
        "michael.anderson@company.com", "555-8124", "4111 1111 1111 1111",
        "X54892136", "92-7845123", "00:1A:2B:3C:4D:5E", "10.25.64.112",
        "sk_test_51NxQpYJQWERTY123456789ABCDEFG",
        "eyJhbGciOiJIUzI1NiJ9.TESTPAYLOAD.TESTSIG",
    ]:
        assert secret not in out, "leaked: " + secret
