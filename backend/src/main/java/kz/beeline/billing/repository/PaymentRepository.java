package kz.beeline.billing.repository;

import kz.beeline.billing.model.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    List<Payment> findBySubscriberIdOrderByCreatedAtDescIdDesc(Long subscriberId);

    @Modifying
    @Query("delete from Payment x where x.subscriber.id = :id")
    void deleteBySubscriberId(@org.springframework.data.repository.query.Param("id") Long id);
}
