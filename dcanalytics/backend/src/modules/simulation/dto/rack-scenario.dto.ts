import { IsArray, IsOptional, IsString } from 'class-validator';

export class RackScenarioDto {
  @IsOptional()
  @IsString()
  rackId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  rackIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  demoRackIds?: string[];
}
