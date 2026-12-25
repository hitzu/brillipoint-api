import { ConflictException } from '@nestjs/common';
import { EntityManager, LessThan, MoreThan } from 'typeorm';

import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { Booking } from './entities/booking.entity';

const AGENDA_LOCK = 74_001;

/** Serializes "is it free? then take it" across every writer of the agenda. */
export const lockAgenda = async (manager: EntityManager) => {
  await manager.query('SELECT pg_advisory_xact_lock($1)', [AGENDA_LOCK]);
};

export const assertAgendaFree = async (
  manager: EntityManager,
  serviceStartsAt: Date,
  serviceEndsAt: Date,
) => {
  const conflicts = await manager.find(Booking, {
    where: {
      serviceStartsAt: LessThan(serviceEndsAt),
      serviceEndsAt: MoreThan(serviceStartsAt),
    },
    order: { serviceStartsAt: 'ASC' },
  });

  if (conflicts.length > 0) {
    throw new ConflictException({
      ...EXCEPTION_RESPONSE.BOOKING_OVERLAP,
      conflicts: conflicts.map((conflict) => ({
        id: conflict.id,
        title: conflict.title,
        serviceStartsAt: conflict.serviceStartsAt,
        serviceEndsAt: conflict.serviceEndsAt,
      })),
    });
  }
};
