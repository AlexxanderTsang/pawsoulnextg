/**
 * Pet Management API Tests
 * Tests pet CRUD operations including sex field validation
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { App } from '@/app';
import request from 'supertest';

describe('Pet Management API', () => {
  let app: App;
  let authToken: string;
  let userId: string;

  beforeEach(async () => {
    app = new App();
    await app.initialize();
    
    // Create a test user with unique email for each test
    const uniqueEmail = `test-${Date.now()}@example.com`;
    const registerResponse = await request(app.express)
      .post('/api/auth/register')
      .send({
        email: uniqueEmail,
        password: 'TestPassword123!',
        confirmPassword: 'TestPassword123!'
      });
    
    authToken = registerResponse.body.data.token;
    userId = registerResponse.body.data.user.id;
  });

  afterEach(async () => {
    await app.stop();
  });

  describe('POST /api/pets - Create Pet', () => {
    it('should create a pet with male sex', async () => {
      const petData = {
        name: 'Max',
        type: 'dog',
        sex: 'Male',
        breed: 'Golden Retriever'
      };

      const response = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send(petData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.name).toBe('Max');
      expect(response.body.data.type).toBe('dog');
      expect(response.body.data.sex).toBe('male'); // Normalized to lowercase
      expect(response.body.data.breed).toBe('Golden Retriever');
    });

    it('should create a pet with female sex', async () => {
      const petData = {
        name: 'Luna',
        type: 'cat',
        sex: 'Female',
        breed: 'Siamese'
      };

      const response = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send(petData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Luna');
      expect(response.body.data.type).toBe('cat');
      expect(response.body.data.sex).toBe('female'); // Normalized to lowercase
    });

    it('should normalize sex values to lowercase', async () => {
      const testCases = ['MALE', 'Male', 'male', 'MaLe'];
      
      for (const sexValue of testCases) {
        const petData = {
          name: `Pet-${sexValue}`,
          type: 'dog',
          sex: sexValue,
          breed: 'Mixed'
        };

        const response = await request(app.express)
          .post('/api/pets')
          .set('Authorization', `Bearer ${authToken}`)
          .send(petData);

        expect(response.status).toBe(201);
        expect(response.body.data.sex).toBe('male');
      }
    });

    it('should reject pet creation without sex field', async () => {
      const petData = {
        name: 'NoSex',
        type: 'dog',
        breed: 'Mixed'
        // sex field missing
      };

      const response = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send(petData);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Pet sex must be either male or female');
    });

    it('should reject invalid sex values', async () => {
      const invalidSexValues = ['unknown', 'other', '', 'neutered', 123, null];
      
      for (const sexValue of invalidSexValues) {
        const petData = {
          name: 'InvalidSex',
          type: 'dog',
          sex: sexValue,
          breed: 'Mixed'
        };

        const response = await request(app.express)
          .post('/api/pets')
          .set('Authorization', `Bearer ${authToken}`)
          .send(petData);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.error).toBe('Pet sex must be either male or female');
      }
    });

    it('should create pet with all optional fields including sex', async () => {
      const petData = {
        name: 'Bella',
        type: 'dog',
        sex: 'Female',
        breed: 'Labrador',
        birthDate: '2020-01-15T00:00:00.000Z',
        profileImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
      };

      const response = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send(petData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Bella');
      expect(response.body.data.sex).toBe('female');
      expect(response.body.data.breed).toBe('Labrador');
      expect(response.body.data.birthDate).toBe('2020-01-15T00:00:00.000Z');
      expect(response.body.data.profileImage).toBeTruthy();
    });
  });

  describe('GET /api/pets - List Pets', () => {
    it('should return pets with sex field', async () => {
      // Create multiple pets
      await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Max', type: 'dog', sex: 'Male', breed: 'Husky' });

      await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Luna', type: 'cat', sex: 'Female', breed: 'Persian' });

      const response = await request(app.express)
        .get('/api/pets')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBe(2);
      
      // Check first pet
      expect(response.body.data[0].name).toBe('Luna'); // Most recent first
      expect(response.body.data[0].sex).toBe('female');
      
      // Check second pet
      expect(response.body.data[1].name).toBe('Max');
      expect(response.body.data[1].sex).toBe('male');
    });
  });

  describe('GET /api/pets/:petId - Get Single Pet', () => {
    it('should return pet with sex field', async () => {
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Charlie', type: 'dog', sex: 'Male', breed: 'Beagle' });

      const petId = createResponse.body.data.id;

      const response = await request(app.express)
        .get(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(petId);
      expect(response.body.data.name).toBe('Charlie');
      expect(response.body.data.sex).toBe('male');
    });
  });

  describe('PUT /api/pets/:petId - Update Pet', () => {
    it('should update pet sex from male to female', async () => {
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Sam', type: 'dog', sex: 'Male', breed: 'Poodle' });

      const petId = createResponse.body.data.id;

      const updateResponse = await request(app.express)
        .put(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sex: 'Female' });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.success).toBe(true);
      expect(updateResponse.body.data.sex).toBe('female');
      expect(updateResponse.body.data.name).toBe('Sam'); // Other fields unchanged
    });

    it('should update pet sex from female to male', async () => {
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Bailey', type: 'cat', sex: 'Female', breed: 'Maine Coon' });

      const petId = createResponse.body.data.id;

      const updateResponse = await request(app.express)
        .put(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sex: 'Male' });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.success).toBe(true);
      expect(updateResponse.body.data.sex).toBe('male');
    });

    it('should reject invalid sex values during update', async () => {
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Rocky', type: 'dog', sex: 'Male', breed: 'Bulldog' });

      const petId = createResponse.body.data.id;

      const updateResponse = await request(app.express)
        .put(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ sex: 'invalid' });

      expect(updateResponse.status).toBe(400);
      expect(updateResponse.body.success).toBe(false);
      expect(updateResponse.body.error).toBe('Pet sex must be either male or female');
    });

    it('should update multiple fields including sex', async () => {
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Daisy', type: 'dog', sex: 'Female', breed: 'Terrier' });

      const petId = createResponse.body.data.id;

      const updateResponse = await request(app.express)
        .put(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Daisy Mae',
          sex: 'Female',
          breed: 'Jack Russell Terrier'
        });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.success).toBe(true);
      expect(updateResponse.body.data.name).toBe('Daisy Mae');
      expect(updateResponse.body.data.sex).toBe('female');
      expect(updateResponse.body.data.breed).toBe('Jack Russell Terrier');
    });
  });

  describe('DELETE /api/pets/:petId - Delete Pet', () => {
    it('should delete pet successfully', async () => {
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Buddy', type: 'dog', sex: 'Male', breed: 'Retriever' });

      const petId = createResponse.body.data.id;

      const deleteResponse = await request(app.express)
        .delete(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(deleteResponse.status).toBe(200);
      expect(deleteResponse.body.success).toBe(true);
      expect(deleteResponse.body.message).toBe('Pet deleted successfully');

      // Verify pet is deleted
      const getResponse = await request(app.express)
        .get(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(getResponse.status).toBe(404);
    });
  });

  describe('Authorization', () => {
    it('should not allow access to another user\'s pet', async () => {
      // Create pet with first user
      const createResponse = await request(app.express)
        .post('/api/pets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Private Pet', type: 'dog', sex: 'Male', breed: 'Shepherd' });

      const petId = createResponse.body.data.id;

      // Create second user
      const secondUserEmail = `test2-${Date.now()}@example.com`;
      const secondUserResponse = await request(app.express)
        .post('/api/auth/register')
        .send({
          email: secondUserEmail,
          password: 'TestPassword123!',
          confirmPassword: 'TestPassword123!'
        });

      const secondUserToken = secondUserResponse.body.data.token;

      // Try to access first user's pet with second user's token
      const getResponse = await request(app.express)
        .get(`/api/pets/${petId}`)
        .set('Authorization', `Bearer ${secondUserToken}`);

      expect(getResponse.status).toBe(403);
      expect(getResponse.body.success).toBe(false);
    });
  });
});
