import { Injectable, Logger, HttpException, InternalServerErrorException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { firstValueFrom } from 'rxjs';
import { AxiosRequestConfig, AxiosError } from 'axios';

export interface DownstreamTargets {
  transaction: string;
  sla: string;
  audit: string;
}

@Injectable()
export class ProxyService {
  private readonly logger = new Logger(ProxyService.name);
  private readonly targets: DownstreamTargets;

  constructor(
    private readonly http: HttpService,
    private readonly cfg: ConfigService,
  ) {
    this.targets = {
      transaction: cfg.getOrThrow('TRANSACTION_SERVICE_URL'),
      sla:         cfg.getOrThrow('SLA_SERVICE_URL'),
      audit:       cfg.getOrThrow('AUDIT_SERVICE_URL'),
    };
  }

  /**
   * Forward an incoming Gateway request to a downstream microservice.
   *
   * - Strips the /api/<service-prefix> segment before forwarding.
   * - Passes the original Authorization header so downstream guards
   *   can also validate the JWT if needed.
   * - Streams the downstream status code and body back to the client.
   */
  async forward(
    req: Request,
    res: Response,
    target: keyof DownstreamTargets,
    downstreamPath: string,
  ): Promise<void> {
    const baseUrl = this.targets[target];
    const url = `${baseUrl}${downstreamPath}`;

    const config: AxiosRequestConfig = {
      method: req.method as any,
      url,
      headers: {
        'Content-Type': 'application/json',
        Authorization: req.headers['authorization'] ?? '',
        'X-Forwarded-For': req.ip,
        'X-Gateway-Version': '1',
      },
      data: ['GET', 'DELETE'].includes(req.method) ? undefined : req.body,
      params: req.query,
      validateStatus: () => true, // let us handle all status codes
    };

    try {
      const response = await firstValueFrom(this.http.request(config));
      res.status(response.status).json(response.data);
    } catch (err: any) {
      const axiosErr = err as AxiosError;
      this.logger.error(
        `Proxy → ${target} [${req.method} ${downstreamPath}] failed: ${axiosErr.message}`,
      );
      throw new InternalServerErrorException(`Downstream service unavailable: ${target}`);
    }
  }
}
