/**
 * Owner Pet Management API Routes
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { DatabaseService } from '@/services/database';
import { authMiddleware } from '@/middleware/auth';
import { petAuthorizationMiddleware } from '@/middleware/pet-authorization';

type PetType = 'dog' | 'cat';
type PetGender = 'male' | 'female' | 'unknown';

interface PetRow {
  id: string;
  user_id: string;
  name: string;
  breed: string | null;
  birth_date: string | null;
  gender: PetGender | null;
  type: PetType;
  profile_image: string | null;
  created_at: string;
  updated_at: string | null;
}

function toPetResponse(row: PetRow) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    breed: row.breed,
    birthDate: row.birth_date,
    gender: row.gender,
    type: row.type,
    profileImage: row.profile_image,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function normalizePetType(type: unknown): PetType | null {
  if (typeof type !== 'string') {
    return null;
  }

  const normalized = type.trim().toLowerCase();
  if (normalized === 'dog' || normalized === 'cat') {
    return normalized;
  }

  return null;
}

function normalizePetGender(value: unknown): PetGender | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'male' || normalized === 'female' || normalized === 'unknown') {
    return normalized;
  }

  return null;
}

function normalizeDateString(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

export function createPetRoutes(db: DatabaseService): Router {
  const router = Router();

  // GET /api/pets
  router.get('/pets', authMiddleware, async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, error: 'Authentication required' });
      }

      const rows = await db.all(
        `
          SELECT id, user_id, name, breed, birth_date, gender, type, profile_image, created_at, updated_at
          FROM pets
          WHERE user_id = ?
          ORDER BY created_at DESC
        `,
        [req.user.userId]
      ) as PetRow[];

      return res.json({
        success: true,
        data: rows.map(toPetResponse)
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch pets',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // POST /api/pets
  router.post('/pets', authMiddleware, async (req: Request, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, error: 'Authentication required' });
      }

      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      const type = normalizePetType(req.body.type);
      const breed = typeof req.body.breed === 'string' && req.body.breed.trim().length > 0
        ? req.body.breed.trim()
        : null;
      const genderProvided = Object.prototype.hasOwnProperty.call(req.body, 'gender');
      let gender: PetGender = 'unknown';
      if (genderProvided) {
        if (req.body.gender === null || req.body.gender === '') {
          gender = 'unknown';
        } else {
          const normalizedGender = normalizePetGender(req.body.gender);
          if (!normalizedGender) {
            return res.status(400).json({
              success: false,
              error: 'Pet gender must be male, female, or unknown'
            });
          }
          gender = normalizedGender;
        }
      }
      const profileImage = typeof req.body.profileImage === 'string' && req.body.profileImage.trim().length > 0
        ? req.body.profileImage.trim()
        : null;

      if (!name || name.length > 80) {
        return res.status(400).json({
          success: false,
          error: 'Pet name is required and must be 1-80 characters'
        });
      }

      if (!type) {
        return res.status(400).json({
          success: false,
          error: 'Pet type must be either dog or cat'
        });
      }

      const birthDate = normalizeDateString(req.body.birthDate);
      if (req.body.birthDate && !birthDate) {
        return res.status(400).json({
          success: false,
          error: 'Invalid birthDate format'
        });
      }

      if (birthDate && new Date(birthDate).getTime() > Date.now()) {
        return res.status(400).json({
          success: false,
          error: 'Birth date cannot be in the future'
        });
      }

      const petId = uuidv4();
      const now = new Date().toISOString();

      await db.run(
        `
          INSERT INTO pets (id, user_id, name, breed, birth_date, gender, type, profile_image, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [petId, req.user.userId, name, breed, birthDate, gender, type, profileImage, now, now]
      );

      const created = await db.get(
        `
          SELECT id, user_id, name, breed, birth_date, gender, type, profile_image, created_at, updated_at
          FROM pets
          WHERE id = ?
        `,
        [petId]
      ) as PetRow | undefined;

      return res.status(201).json({
        success: true,
        data: created ? toPetResponse(created) : null
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        error: 'Failed to create pet',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // GET /api/pets/:petId
  router.get('/pets/:petId', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      const row = await db.get(
        `
          SELECT id, user_id, name, breed, birth_date, gender, type, profile_image, created_at, updated_at
          FROM pets
          WHERE id = ?
        `,
        [req.params.petId]
      ) as PetRow | undefined;

      if (!row) {
        return res.status(404).json({
          success: false,
          error: 'Pet not found'
        });
      }

      return res.json({
        success: true,
        data: toPetResponse(row)
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch pet',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // PUT /api/pets/:petId
  router.put('/pets/:petId', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      const updates: string[] = [];
      const params: unknown[] = [];

      if (typeof req.body.name === 'string') {
        const name = req.body.name.trim();
        if (!name || name.length > 80) {
          return res.status(400).json({
            success: false,
            error: 'Pet name must be 1-80 characters'
          });
        }
        updates.push('name = ?');
        params.push(name);
      }

      if (typeof req.body.breed === 'string') {
        updates.push('breed = ?');
        params.push(req.body.breed.trim() || null);
      }

      if (Object.prototype.hasOwnProperty.call(req.body, 'birthDate')) {
        if (req.body.birthDate === null || req.body.birthDate === '') {
          updates.push('birth_date = ?');
          params.push(null);
        } else {
          const birthDate = normalizeDateString(req.body.birthDate);
          if (!birthDate) {
            return res.status(400).json({
              success: false,
              error: 'Invalid birthDate format'
            });
          }
          updates.push('birth_date = ?');
          params.push(birthDate);
        }
      }

      if (Object.prototype.hasOwnProperty.call(req.body, 'gender')) {
        if (req.body.gender === null || req.body.gender === '') {
          updates.push('gender = ?');
          params.push(null);
        } else {
          const gender = normalizePetGender(req.body.gender);
          if (!gender) {
            return res.status(400).json({
              success: false,
              error: 'Pet gender must be male, female, or unknown'
            });
          }
          updates.push('gender = ?');
          params.push(gender);
        }
      }

      if (Object.prototype.hasOwnProperty.call(req.body, 'type')) {
        const type = normalizePetType(req.body.type);
        if (!type) {
          return res.status(400).json({
            success: false,
            error: 'Pet type must be either dog or cat'
          });
        }
        updates.push('type = ?');
        params.push(type);
      }

      if (Object.prototype.hasOwnProperty.call(req.body, 'profileImage')) {
        if (req.body.profileImage === null || req.body.profileImage === '') {
          updates.push('profile_image = ?');
          params.push(null);
        } else if (typeof req.body.profileImage === 'string') {
          updates.push('profile_image = ?');
          params.push(req.body.profileImage.trim());
        } else {
          return res.status(400).json({
            success: false,
            error: 'profileImage must be a string or null'
          });
        }
      }

      if (updates.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No valid fields provided for update'
        });
      }

      updates.push('updated_at = ?');
      params.push(new Date().toISOString(), req.params.petId);

      await db.run(
        `UPDATE pets SET ${updates.join(', ')} WHERE id = ?`,
        params as any[]
      );

      const updated = await db.get(
        `
          SELECT id, user_id, name, breed, birth_date, gender, type, profile_image, created_at, updated_at
          FROM pets
          WHERE id = ?
        `,
        [req.params.petId]
      ) as PetRow | undefined;

      return res.json({
        success: true,
        data: updated ? toPetResponse(updated) : null
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        error: 'Failed to update pet',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // DELETE /api/pets/:petId
  router.delete('/pets/:petId', authMiddleware, petAuthorizationMiddleware, async (req: Request, res: Response) => {
    try {
      await db.run('DELETE FROM pets WHERE id = ?', [req.params.petId]);

      return res.json({
        success: true,
        message: 'Pet deleted successfully'
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        error: 'Failed to delete pet',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  return router;
}
