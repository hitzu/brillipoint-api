import type { StoragePort } from '../../src/common/storage/storage.port';

export interface StorageContractFixture {
  port: StoragePort;
  putEventObject(path: string): Promise<void>;
}

export function testStoragePort(
  createFixture: () => StorageContractFixture | Promise<StorageContractFixture>,
) {
  describe('StoragePort contract', () => {
    it('lists event objects by their bucket-relative paths', async () => {
      // Arrange
      const { port, putEventObject } = await createFixture();
      const prefix = 'storage-contract/list';
      const path = `${prefix}/sample.jpg`;
      await putEventObject(path);

      // Act
      const paths = await port.listFiles(port.eventsBucket, prefix);

      // Assert
      expect(paths).toContain(path);
    });

    it('removes only the requested event paths', async () => {
      // Arrange
      const { port, putEventObject } = await createFixture();
      const prefix = 'storage-contract/remove';
      const removed = `${prefix}/remove.jpg`;
      const retained = `${prefix}/retain.jpg`;
      await putEventObject(removed);
      await putEventObject(retained);

      // Act
      await port.removeFiles(port.eventsBucket, [removed]);

      // Assert
      const paths = await port.listFiles(port.eventsBucket, prefix);
      expect(paths).toContain(retained);
      expect(paths).not.toContain(removed);
    });

    it('signs uploads without requiring callers to consume a provider token', async () => {
      // Arrange
      const { port } = await createFixture();
      const path = 'storage-contract/sign/sample.jpg';

      // Act
      const url = new URL(await port.signUploadUrl(path, port.eventsBucket));

      // Assert
      expect(url.pathname).toContain(path);
    });
  });
}
