import { IsString } from 'class-validator';

export class RackScenarioDto {
  @IsString()
  rackId: string;
}
