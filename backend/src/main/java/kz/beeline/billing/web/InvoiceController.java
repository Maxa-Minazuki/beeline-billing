package kz.beeline.billing.web;

import kz.beeline.billing.dto.Dtos.*;
import kz.beeline.billing.security.CurrentUser;
import kz.beeline.billing.service.BillingService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Шоттар: шығару, төлеу, тарих, CSV. */
@RestController
@RequestMapping("/api/invoices")
public class InvoiceController {
    private final BillingService billing;

    public InvoiceController(BillingService billing) { this.billing = billing; }

    @GetMapping
    public List<InvoiceDto> list() { return billing.invoices(CurrentUser.id()); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public InvoiceResult create() { return billing.createInvoice(CurrentUser.id()); }

    @PostMapping("/{id}/pay")
    public InvoiceResult pay(@PathVariable Long id) { return billing.pay(CurrentUser.id(), id); }

    @GetMapping("/export")
    public ResponseEntity<String> export() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"invoices.csv\"")
                .contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8))
                .body(billing.invoicesCsv(CurrentUser.id()));
    }
}
