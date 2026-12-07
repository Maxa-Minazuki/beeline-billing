package kz.beeline.billing.web;

import kz.beeline.billing.dto.Dtos.TariffDto;
import kz.beeline.billing.model.Tariff;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** Кірмей-ақ қолжетімді: тарифтер тізімі және сервердің күйі. */
@RestController
@RequestMapping("/api")
public class PublicController {

    @GetMapping("/tariffs")
    public List<TariffDto> tariffs() { return Arrays.stream(Tariff.values()).map(TariffDto::of).toList(); }

    @GetMapping("/health")
    public Map<String, String> health() { return Map.of("status", "ok", "service", "beeline-billing"); }
}
