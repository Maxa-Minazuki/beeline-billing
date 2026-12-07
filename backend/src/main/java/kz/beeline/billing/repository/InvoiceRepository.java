package kz.beeline.billing.repository;

import kz.beeline.billing.model.Invoice;
import kz.beeline.billing.model.InvoiceStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {
    List<Invoice> findBySubscriberIdOrderByCreatedAtDescIdDesc(Long subscriberId);
    Optional<Invoice> findFirstBySubscriberIdAndStatus(Long subscriberId, InvoiceStatus status);
    Optional<Invoice> findByIdAndSubscriberId(Long id, Long subscriberId);

    @Modifying
    @Query("delete from Invoice x where x.subscriber.id = :id")
    void deleteBySubscriberId(@org.springframework.data.repository.query.Param("id") Long id);
}
