import { z } from 'zod'

// Tipos basicos dos `dados` (Fase 1A, Task 7). Dinheiro e inteiro em centavos.
export const uuid = z.uuid()
export const centavos = z.number().int().min(0).max(100_000_000)
export const centavosPositivos = z.number().int().min(1).max(100_000_000)
export const texto = (max: number) => z.string().trim().min(1).max(max)
export const instanteIso = z.iso.datetime() // UTC com `Z`, sem deslocamento
