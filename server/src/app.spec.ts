import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

class EchoDto {
  @IsString() name!: string;
}

@Controller('test')
class ProbeController {
  @Get('boom')
  boom(): never {
    throw new Error('db password is hunter2');
  }

  @Post('echo')
  echo(@Body() dto: EchoDto): EchoDto {
    return dto;
  }
}

describe('App (security base)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('GET /health → 200 with helmet headers', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CORS allows only CLIENT_URL', async () => {
    const ok = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://localhost:3000');
    expect(ok.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect(ok.headers['access-control-allow-credentials']).toBe('true');

    const bad = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'https://evil.example');
    // fixed origin is always sent; the browser blocks because it ≠ the caller's origin
    expect(bad.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
  });

  it('unknown errors → generic 500, no details leaked', async () => {
    const res = await request(app.getHttpServer())
      .get('/test/boom')
      .expect(500);
    expect(res.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
    });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });

  it('404 keeps its message', async () => {
    const res = await request(app.getHttpServer()).get('/nope').expect(404);
    expect(res.body).toMatchObject({ statusCode: 404 });
  });

  it('ValidationPipe rejects unknown and invalid fields', async () => {
    await request(app.getHttpServer())
      .post('/test/echo')
      .send({ name: 'a', $where: '1' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/test/echo')
      .send({ name: 5 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/test/echo')
      .send({ name: 'a' })
      .expect(201, { name: 'a' });
  });

  it('malformed JSON → 400, not 500', async () => {
    await request(app.getHttpServer())
      .post('/test/echo')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
  });

  it('body over 1 MB → 413, not 500', async () => {
    const res = await request(app.getHttpServer())
      .post('/test/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ name: 'a'.repeat(1_100_000) }))
      .expect(413);
    expect(res.body).toEqual({
      statusCode: 413,
      message: 'request entity too large',
    });
  });
});
