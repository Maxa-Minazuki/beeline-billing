package kz.beeline.billing.repository;

import kz.beeline.billing.model.Subscriber;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface SubscriberRepository extends JpaRepository<Subscriber, Long> {
    Optional<Subscriber> findByPhone(String phone);
    boolean existsByPhone(String phone);
}
